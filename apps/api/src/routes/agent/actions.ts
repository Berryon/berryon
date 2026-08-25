import { zValidator } from "@hono/zod-validator";
import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../db";
import { agentEvents, agentRuns } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { buildCanvasChangePayload } from "./canvas-change-events";

const actionAckSchema = z.object({
  runId: z.string().uuid(),
  projectId: z.string().uuid(),
  toolCallId: z.string().min(1),
  success: z.boolean(),
  error: z.string().max(500).optional(),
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
  const latestStatus = statuses.at(-1)?.payload as { status?: unknown } | undefined;
  if (latestStatus?.status === "success" || latestStatus?.status === "error") {
    return ok(c, { status: latestStatus.status });
  }
  if (latestStatus?.status !== "dispatched") {
    return errors.badRequest(c, "Canvas action is not awaiting confirmation");
  }

  const callPayload = toolCall.payload as {
    toolCallId: string;
    toolName: string;
    labelKey?: string;
    input?: unknown;
    costsCredits?: boolean;
  };
  const status = input.success ? "success" : "error";
  await db.transaction(async (tx) => {
    await tx.insert(agentEvents).values({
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
      },
    });
    if (!input.success) return;

    const canvasChange = buildCanvasChangePayload(
      {
        toolUseId: callPayload.toolCallId,
        name: callPayload.toolName,
        input: toRecord(callPayload.input),
      },
      { status: "success" },
    );
    if (canvasChange) {
      await tx.insert(agentEvents).values({
        runId: input.runId,
        projectId: input.projectId,
        userId: session.user.id,
        type: "canvas_change",
        payload: canvasChange,
      });
    }
  });

  return ok(c, { status });
});

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export default actionsRoute;
