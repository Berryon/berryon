import { createHash } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import { agentContextSchema } from "@repo/shared";
import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../db";
import { agentEvents, agentRuns } from "../../db/schema";
import { assertMediaResourceAccess, collectMediaReferences } from "../../lib/media-resource-access";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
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
  if (input.canvasChange && !input.success) {
    return errors.badRequest(c, "Failed actions cannot report a canvas change");
  }
  if (
    input.canvasContext &&
    (!input.success || !["move_shape", "arrange_shapes"].includes(callPayload.toolName))
  ) {
    return errors.badRequest(c, "Canvas observation does not match the dispatched tool");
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
  const latestStatus = statuses.at(-1)?.payload as { status?: unknown } | undefined;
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
  if (toolName !== "generate_image" && toolName !== "generate_video") return null;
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
