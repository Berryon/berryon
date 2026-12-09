import { createHash } from "node:crypto";
import { ERROR_CODES, generationTaskAgentOriginSchema } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { db } from "../db";
import { agentEvents, agentRuns, generationTasks } from "../db/schema";

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type AgentTaskOutcomeReconciliation =
  | "inserted"
  | "already_recorded"
  | "not_agent_task"
  | "not_terminal"
  | "origin_event_pending"
  | "run_missing";

const TERMINAL_TASK_STATUSES = new Set(["succeeded", "failed", "cancelled"]);
const generationTaskIdSchema = z.guid();

export async function reconcileAgentGenerationTaskOutcomeTx(
  tx: DbTransaction,
  taskId: string,
): Promise<AgentTaskOutcomeReconciliation> {
  if (!generationTaskIdSchema.safeParse(taskId).success) return "not_agent_task";
  const [task] = await tx
    .select({
      id: generationTasks.id,
      projectId: generationTasks.projectId,
      userId: generationTasks.userId,
      source: generationTasks.source,
      status: generationTasks.status,
      requestPayload: generationTasks.requestPayload,
      errorCode: generationTasks.errorCode,
    })
    .from(generationTasks)
    .where(eq(generationTasks.id, taskId))
    .limit(1)
    .for("update");

  if (!task || task.source !== "agent") return "not_agent_task";
  if (!TERMINAL_TASK_STATUSES.has(task.status)) return "not_terminal";

  const origin = readAgentOrigin(task.requestPayload);
  if (!origin || !task.projectId) return "not_agent_task";

  const [run] = await tx
    .select({ id: agentRuns.id })
    .from(agentRuns)
    .where(
      and(
        eq(agentRuns.id, origin.runId),
        eq(agentRuns.projectId, task.projectId),
        eq(agentRuns.userId, task.userId),
      ),
    )
    .limit(1);
  if (!run) return "run_missing";

  const [originEvent] = await tx
    .select({ id: agentEvents.id })
    .from(agentEvents)
    .where(
      and(
        eq(agentEvents.runId, origin.runId),
        eq(agentEvents.type, "tool_status"),
        sql`${agentEvents.payload}->>'taskId' = ${task.id}`,
        sql`${agentEvents.payload}->>'toolCallId' = ${origin.toolCallId}`,
      ),
    )
    .limit(1);
  if (!originEvent) return "origin_event_pending";

  const eventId = buildTaskEventId(task.id);
  const inserted = await tx
    .insert(agentEvents)
    .values({
      id: eventId,
      runId: origin.runId,
      projectId: task.projectId,
      userId: task.userId,
      type: "tool_status",
      payload: {
        toolCallId: origin.toolCallId,
        toolName: origin.toolName,
        status: task.status === "succeeded" ? "success" : "error",
        taskId: task.id,
        taskStatus: task.status,
        // Agent events reach the chat and later model context; carry only the error code.
        ...(task.status === "succeeded" ? {} : { errorCode: outcomeErrorCode(task) }),
        costsCredits: true,
      },
    })
    .onConflictDoNothing({ target: agentEvents.id })
    .returning({ id: agentEvents.id });

  return inserted.length > 0 ? "inserted" : "already_recorded";
}

function outcomeErrorCode(task: { status: string; errorCode: string | null }) {
  if (task.errorCode) return task.errorCode;
  return task.status === "cancelled" ? "task_cancelled" : ERROR_CODES.PROVIDER_EXECUTION_FAILED;
}

function readAgentOrigin(requestPayload: unknown) {
  if (!requestPayload || typeof requestPayload !== "object" || Array.isArray(requestPayload)) {
    return null;
  }
  const metadata = (requestPayload as Record<string, unknown>).metadata;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const parsed = generationTaskAgentOriginSchema.safeParse(
    (metadata as Record<string, unknown>).agent,
  );
  return parsed.success ? parsed.data : null;
}

function buildTaskEventId(taskId: string): string {
  const bytes = createHash("sha256")
    .update(`agent-generation-task-outcome:v1:${taskId}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
