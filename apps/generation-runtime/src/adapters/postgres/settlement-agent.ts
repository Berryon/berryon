import type postgres from "postgres";
import { z } from "zod";
import { isRecoverableDeliveryTimeout } from "../../workflow/delivery-policy";
import type { SettlementTaskRow } from "./settlement-types";

type Transaction = postgres.TransactionSql;

const originSchema = z.object({
  runId: z.guid(),
  toolCallId: z.string().min(1).max(200),
  toolName: z.string().min(1).max(120),
});

function readAgentOrigin(requestPayload: unknown) {
  if (!requestPayload || typeof requestPayload !== "object" || Array.isArray(requestPayload)) {
    return null;
  }
  const metadata = (requestPayload as Record<string, unknown>).metadata;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const parsed = originSchema.safeParse((metadata as Record<string, unknown>).agent);
  return parsed.success ? parsed.data : null;
}

async function buildOutcomeEventId(taskId: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`agent-generation-task-outcome:v1:${taskId}`),
    ),
  ).slice(0, 16);
  digest[6] = (digest[6] & 0x0f) | 0x40;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = [...digest].map((value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function reconcileAgentOutcomeTx(
  tx: Transaction,
  task: SettlementTaskRow,
  terminalStatus: "succeeded" | "failed" | "cancelled",
  errorMessage: string | null,
): Promise<void> {
  if (task.source !== "agent" || !task.projectId) return;
  const origin = readAgentOrigin(task.requestPayload);
  if (!origin) return;

  const [run] = await tx<{ id: string }[]>`
    SELECT id
    FROM agent_runs
    WHERE id = ${origin.runId}
      AND project_id = ${task.projectId}
      AND user_id = ${task.userId}
    LIMIT 1
  `;
  if (!run) return;

  if ((task.requestPayload as { metadata?: { deliverable?: unknown } })?.metadata?.deliverable) {
    // The same row is both the runnable cursor and the deduplicated terminal notification.
    await tx`UPDATE agent_deliverables d SET due_at=now()
      FROM agent_deliverable_attempts a WHERE a.id=${task.taskId} AND a.deliverable_id=d.id
      AND d.id=${origin.runId} AND d.project_id=${task.projectId} AND d.user_id=${task.userId}`;
  }

  const [originEvent] = await tx<{ id: string }[]>`
    SELECT id
    FROM agent_events
    WHERE run_id = ${origin.runId}
      AND type = 'tool_status'
      AND payload->>'taskId' = ${task.taskId}
      AND payload->>'toolCallId' = ${origin.toolCallId}
    LIMIT 1
  `;
  if (!originEvent) return;
  const lateDelivery = terminalStatus === "succeeded" && isRecoverableDeliveryTimeout(task);

  await tx`
    INSERT INTO agent_events (id, run_id, project_id, user_id, type, payload)
    VALUES (
      ${await buildOutcomeEventId(task.taskId)},
      ${origin.runId},
      ${task.projectId},
      ${task.userId},
      'tool_status',
      ${tx.json({
        toolCallId: origin.toolCallId,
        toolName: origin.toolName,
        status: terminalStatus === "succeeded" ? "success" : "error",
        taskId: task.taskId,
        taskStatus: terminalStatus,
        ...(errorMessage ? { error: errorMessage } : {}),
        costsCredits: !lateDelivery,
      })}
    )
    ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload
    WHERE ${lateDelivery} AND agent_events.payload->>'taskStatus' = 'failed'
  `;
}
