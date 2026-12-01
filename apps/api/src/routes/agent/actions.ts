import { createHash } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import { agentContextSchema, boardDispatchSchema } from "@repo/shared";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../db";
import { agentEvents, agentRuns, generationTasks, projects } from "../../db/schema";
import { originalAgentDecomposition } from "../../lib/generation-task-service";
import { assertMediaResourceAccess, collectMediaReferences } from "../../lib/media-resource-access";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { boardSaveMatches, boardShapeId } from "./brand-board-store";
import { buildCanvasChangePayload } from "./canvas-change-events";

const actionAckSchema = z.object({
  runId: z.guid(),
  projectId: z.guid(),
  toolCallId: z.string().min(1),
  success: z.boolean(),
  error: z.string().max(500).optional(),
  canvasContext: agentContextSchema.optional(),
  canvasChange: z
    .object({
      action: z.enum(["create", "update", "delete"]),
      shapeIds: z.array(z.string().min(1).max(4_000)).min(1).max(16),
      taskId: z.guid().optional(),
    })
    .optional(),
});

const actionsRoute = new Hono().post("/ack", zValidator("json", actionAckSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

  const input = c.req.valid("json");
  const { error: projectError } = await verifyProjectAccess(c, input.projectId, session.user.id);
  if (projectError) return projectError;

  const run = await db.query.agentRuns.findFirst({
    where: and(
      eq(agentRuns.id, input.runId),
      eq(agentRuns.projectId, input.projectId),
      eq(agentRuns.userId, session.user.id),
    ),
  });
  if (!run) return errors.notFound(c, "Agent run not found");

  const change = input.canvasChange;
  if (change?.taskId) {
    const [task] = await db
      .select({
        status: generationTasks.status,
        results: generationTasks.results,
        runId: sql<string>`${generationTasks.requestPayload} #>> '{metadata,agent,runId}'`,
        toolCallId: sql<string>`${generationTasks.requestPayload} #>> '{metadata,agent,toolCallId}'`,
        applied: sql<boolean>`jsonb_exists((${projects.canvasData} #> '{document,store,document:document,meta,appliedDecomposeTasks}')::jsonb, ${change.taskId})`,
      })
      .from(generationTasks)
      .innerJoin(projects, eq(projects.id, generationTasks.projectId))
      .where(
        and(
          eq(generationTasks.id, change.taskId),
          eq(generationTasks.userId, session.user.id),
          eq(generationTasks.projectId, input.projectId),
          isNull(generationTasks.deletedAt),
          originalAgentDecomposition(),
        ),
      );
    if (task) {
      const rootId = `shape:decompose-result-${change.taskId}`;
      const layerIds = new Set(
        (task.results ?? []).flatMap((r) =>
          r.layerMetadata
            ? [`shape:decompose-layer-${change.taskId}-${r.layerMetadata.layerIndex}`]
            : [],
        ),
      );
      const hasResultShapes =
        (change.shapeIds.length === 1 && change.shapeIds[0] === rootId) ||
        (change.shapeIds.length === layerIds.size &&
          new Set(change.shapeIds).size === layerIds.size &&
          change.shapeIds.every((id) => layerIds.has(id)));
      if (
        task.runId !== input.runId ||
        task.toolCallId !== input.toolCallId ||
        !input.success ||
        input.canvasContext ||
        change.action === "delete" ||
        task.status !== "succeeded" ||
        !task.applied ||
        layerIds.size === 0 ||
        !hasResultShapes
      ) {
        return errors.badRequest(c, "Layer result does not match a saved decomposition");
      }
      // The task row survives a lost SSE or Agent history write. A saved result is sufficient proof.
      await db
        .insert(agentEvents)
        .values({
          id: buildAckEventId("decompose-result", input.runId, input.toolCallId, change.taskId),
          runId: input.runId,
          projectId: input.projectId,
          userId: session.user.id,
          type: "canvas_change",
          payload: { ...change, toolCallId: input.toolCallId },
        })
        .onConflictDoNothing({ target: agentEvents.id });
      return ok(c, { status: "success" });
    }
  }

  const rows = await db
    .select()
    .from(agentEvents)
    .where(
      and(
        eq(agentEvents.runId, input.runId),
        eq(agentEvents.projectId, input.projectId),
        eq(agentEvents.userId, session.user.id),
      ),
    )
    .orderBy(asc(agentEvents.sequence));
  const toolCall = rows.find((row) => {
    if (row.type !== "tool_call") return false;
    const payload = row.payload as { toolCallId?: unknown; mutatesCanvas?: unknown };
    return payload.toolCallId === input.toolCallId && payload.mutatesCanvas === true;
  });
  if (!toolCall) return errors.badRequest(c, "Canvas action not found");

  const statuses = rows.filter((row) => {
    if (row.type !== "tool_status") return false;
    return (row.payload as { toolCallId?: unknown }).toolCallId === input.toolCallId;
  });
  const callPayload = toolCall.payload as {
    toolCallId: string;
    toolName: string;
    labelKey?: string;
    input?: unknown;
    costsCredits?: boolean;
  };
  if (callPayload.toolName === "decompose_image") {
    return errors.badRequest(c, "A matching saved decomposition task is required");
  }
  if (input.canvasChange && !input.success) {
    return errors.badRequest(c, "Failed actions cannot report a canvas change");
  }
  if (
    input.canvasContext &&
    (!input.success || !["move_shape", "arrange_shapes"].includes(callPayload.toolName))
  ) {
    return errors.badRequest(c, "Canvas observation does not match the dispatched tool");
  }
  if (callPayload.toolName === "create_brand_board" && !change?.taskId && input.success) {
    const parsed = boardDispatchSchema.safeParse(toRecord(callPayload.input).board);
    if (
      !parsed.success ||
      !(await boardSaveMatches(
        { projectId: input.projectId, userId: session.user.id },
        parsed.data,
      ))
    )
      return errors.badRequest(c, "Board slots are missing from the saved frame");
    const board = parsed.data;
    const id = board.mode === "create" ? board.frame.boardId : board.boardId;
    if (
      change &&
      (change.action !== (board.mode === "create" ? "create" : "update") ||
        change.shapeIds.length !== 1 ||
        change.shapeIds[0] !== boardShapeId(id))
    )
      return errors.badRequest(c, "Board frame does not match the dispatch");
  }
  const suppliedCanvasChange = validateCanvasChange(
    input.canvasChange,
    callPayload.toolName,
    callPayload.toolCallId,
    statuses,
  );
  if (input.canvasChange && !suppliedCanvasChange) {
    return errors.badRequest(c, "Canvas change does not match the dispatched tool");
  }
  const derivedCanvasChange = input.success
    ? buildCanvasChangePayload(
        {
          toolUseId: callPayload.toolCallId,
          name: callPayload.toolName,
          input: toRecord(callPayload.input),
        },
        { status: "success" },
      )
    : null;
  const canvasChange = suppliedCanvasChange ?? derivedCanvasChange;
  const saveStatuses =
    callPayload.toolName === "create_brand_board"
      ? statuses.filter((row) => !toRecord(row.payload).taskId)
      : statuses;
  const latestStatus = saveStatuses.at(-1)?.payload as { status?: unknown } | undefined;
  const terminalStatus =
    latestStatus?.status === "success" || latestStatus?.status === "error"
      ? latestStatus.status
      : null;
  if (!terminalStatus && latestStatus?.status !== "dispatched") {
    return errors.badRequest(c, "Canvas action is not awaiting confirmation");
  }

  if (!terminalStatus && input.canvasContext) {
    try {
      await assertMediaResourceAccess(session.user.id, collectMediaReferences(input.canvasContext));
    } catch {
      return errors.forbidden(c, "Canvas media must be accessible to this account");
    }
  }

  const status = terminalStatus ?? (input.success ? "success" : "error");
  await db.transaction(async (tx) => {
    if (!terminalStatus) {
      await tx
        .insert(agentEvents)
        .values({
          id: buildAckEventId("status", input.runId, input.toolCallId),
          runId: input.runId,
          projectId: input.projectId,
          userId: session.user.id,
          type: "tool_status",
          payload: {
            toolCallId: input.toolCallId,
            toolName: callPayload.toolName,
            status,
            labelKey: callPayload.labelKey,
            error: input.success ? undefined : input.error || "Canvas action failed",
            mutatesCanvas: true,
            costsCredits: callPayload.costsCredits,
            canvasContext: input.success ? input.canvasContext : undefined,
          },
        })
        .onConflictDoNothing({ target: agentEvents.id });
    }
    if (canvasChange) {
      await tx
        .insert(agentEvents)
        .values({
          id: buildAckEventId(
            "canvas",
            input.runId,
            input.toolCallId,
            canvasChange.taskId ?? "",
            canvasChange.action,
            ...[...canvasChange.shapeIds].sort(),
          ),
          runId: input.runId,
          projectId: input.projectId,
          userId: session.user.id,
          type: "canvas_change",
          payload: canvasChange,
        })
        .onConflictDoNothing({ target: agentEvents.id });
    }
  });

  return ok(c, { status });
});

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function validateCanvasChange(
  change: z.infer<typeof actionAckSchema>["canvasChange"],
  toolName: string,
  toolCallId: string,
  statuses: Array<{ payload: unknown }>,
) {
  if (!change) return null;
  if (toolName === "create_script") {
    return change.action === "create" && !change.taskId ? { ...change, toolCallId } : null;
  }
  if (toolName === "create_brand_board" && !change.taskId) return { ...change, toolCallId };
  if (!["generate_image", "generate_video", "create_brand_board"].includes(toolName)) return null;
  if (!change.taskId || (change.action !== "update" && change.action !== "delete")) return null;
  const hasTask = statuses.some(
    ({ payload }) =>
      toRecord(payload).taskId === change.taskId &&
      typeof toRecord(payload).toolCallId === "string",
  );
  return hasTask ? { ...change, toolCallId } : null;
}

function buildAckEventId(...parts: string[]): string {
  const bytes = createHash("sha256")
    .update(JSON.stringify(["agent-action-ack:v1", ...parts]))
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export default actionsRoute;
