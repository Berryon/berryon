import { settleDeliveryTimeoutTx } from "../adapters/postgres/settlement-preflight";
import type { GenerationWorkflowBindingLike } from "../dispatch/dispatch";
import type { PostgresClient } from "../outbox/repository";
import {
  GENERATION_RECOVERY_WINDOW_MS,
  generationDeliveryDeadlineSql,
  isRecoverableDeliveryTimeout,
} from "./delivery-policy";

const STALE_AFTER_MS = 2 * 60_000;
const RESTART_COOLDOWN_MS = 30_000;
const BATCH_SIZE = 25;
const DEADLINE_BATCH_SIZE = 100;

type RecoveryRow = {
  taskId: string;
  workflowInstanceId: string | null;
  status: string;
  errorCode: string | null;
  creditsReservationStatus: string;
  cancellationRequestedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  updatedAtVersion: string;
  attemptStatus: string | null;
  attemptStartedAt: Date | null;
  providerRequestId: string | null;
  callbackRequestId: string | null;
  hasOutputs: boolean;
  recoveryPending: boolean;
};

export type GenerationWorkflowRecoverySummary = {
  scanned: number;
  reconciled: number;
  active: number;
  failures: Array<{ taskId: string; error: string }>;
};

const RECOVERY_SELECT = `SELECT
  task.id AS "taskId", task.workflow_instance_id AS "workflowInstanceId",
  task.status, task.error_code AS "errorCode",
  task.credits_reservation_status AS "creditsReservationStatus",
  task.cancellation_requested_at AS "cancellationRequestedAt", task.deleted_at AS "deletedAt",
  task.created_at AS "createdAt", task.updated_at AS "updatedAt",
  task.updated_at::text AS "updatedAtVersion",
  attempt.status AS "attemptStatus", attempt.started_at AS "attemptStartedAt",
  attempt.provider_request_id AS "providerRequestId", attempt.callback_request_id AS "callbackRequestId",
  (attempt.provider_outputs IS NOT NULL) AS "hasOutputs",
  COALESCE(attempt.recovery_pending, FALSE) AS "recoveryPending"
FROM generation_tasks AS task
LEFT JOIN LATERAL (
  SELECT id, status, started_at, provider_request_id, callback_request_id, provider_outputs, recovery_pending
  FROM generation_attempts WHERE task_id = task.id
  ORDER BY number DESC LIMIT 1
) AS attempt ON TRUE`;

function canResume(row: RecoveryRow, now: Date): boolean {
  if (row.deletedAt || !row.workflowInstanceId) return false;
  const active = ["awaiting_submission", "queued", "running"].includes(row.status);
  if (!active && !isRecoverableDeliveryTimeout(row)) return false;
  if (now.getTime() - row.createdAt.getTime() > GENERATION_RECOVERY_WINDOW_MS) return false;
  if (active && row.cancellationRequestedAt) return true;
  if (["succeeded", "cancelled", "failed"].includes(row.attemptStatus ?? "")) return false;
  if (row.providerRequestId || row.callbackRequestId || row.hasOutputs) return true;
  // A started request without an identity is not safe to submit again. Wait for a callback.
  return (
    active && !row.attemptStartedAt && (!row.attemptStatus || row.attemptStatus === "prepared")
  );
}

export async function recoverErroredGenerationWorkflows(
  client: PostgresClient,
  workflow: GenerationWorkflowBindingLike,
  now = new Date(),
): Promise<GenerationWorkflowRecoverySummary> {
  const summary: GenerationWorkflowRecoverySummary = {
    scanned: 0,
    reconciled: 0,
    active: 0,
    failures: [],
  };
  const recordFailure = (taskId: string, error: unknown) => {
    summary.failures.push({ taskId, error: error instanceof Error ? error.name : "UnknownError" });
  };
  let deadlineCursor: string | null = null;
  // Customer deadlines are drained separately: live Workflows cannot crowd refunds out of a page.
  while (true) {
    const overdue: { taskId: string }[] = await client.unsafe<{ taskId: string }[]>(
      `SELECT id AS "taskId" FROM generation_tasks
       WHERE execution_engine = 'cloudflare_workflow'
         AND status IN ('awaiting_submission', 'queued', 'running')
         AND created_at + ${generationDeliveryDeadlineSql()} <= $1::timestamptz
         AND ($2::uuid IS NULL OR id > $2::uuid)
       ORDER BY id LIMIT $3::integer`,
      [now.toISOString(), deadlineCursor, DEADLINE_BATCH_SIZE],
    );
    if (overdue.length === 0) break;
    summary.scanned += overdue.length;
    for (const row of overdue) {
      deadlineCursor = row.taskId;
      try {
        const expired = await client.begin((tx) => settleDeliveryTimeoutTx(tx, row.taskId, now));
        if (expired) summary.reconciled += 1;
        else summary.active += 1;
      } catch (error) {
        recordFailure(row.taskId, error);
      }
    }
  }

  let resumeCursor: string | null = null;
  while (true) {
    const rows: RecoveryRow[] = await client.unsafe<RecoveryRow[]>(
      `${RECOVERY_SELECT}
     WHERE task.execution_engine = 'cloudflare_workflow' AND task.deleted_at IS NULL
       AND task.created_at <= $1::timestamptz AND task.created_at > $3::timestamptz
       AND ($6::uuid IS NULL OR task.id > $6::uuid)
       AND ((attempt.recovery_pending AND task.updated_at <= $5::timestamptz)
         OR task.updated_at <= $2::timestamptz)
       AND (
         (task.status IN ('awaiting_submission', 'queued', 'running')
           AND task.created_at + ${generationDeliveryDeadlineSql("task")} > $1::timestamptz AND (
           task.cancellation_requested_at IS NOT NULL
           OR ((attempt.id IS NULL OR attempt.status NOT IN ('succeeded', 'cancelled', 'failed'))
               AND (attempt.provider_request_id IS NOT NULL OR attempt.callback_request_id IS NOT NULL
                OR attempt.provider_outputs IS NOT NULL OR attempt.id IS NULL
                OR (attempt.status = 'prepared' AND attempt.started_at IS NULL)))))
         OR (task.status = 'failed' AND task.error_code = 'generation_delivery_timeout'
             AND task.credits_reservation_status = 'refunded'
             AND task.cancellation_requested_at IS NULL
             AND attempt.status NOT IN ('succeeded', 'cancelled', 'failed')
             AND (attempt.provider_request_id IS NOT NULL OR attempt.callback_request_id IS NOT NULL
                  OR attempt.provider_outputs IS NOT NULL))
       )
     ORDER BY task.id
     LIMIT $4::integer`,
      [
        now.toISOString(),
        new Date(now.getTime() - STALE_AFTER_MS).toISOString(),
        new Date(now.getTime() - GENERATION_RECOVERY_WINDOW_MS).toISOString(),
        BATCH_SIZE,
        new Date(now.getTime() - RESTART_COOLDOWN_MS).toISOString(),
        resumeCursor,
      ],
    );
    if (rows.length === 0) break;
    summary.scanned += rows.length;
    for (const row of rows) {
      resumeCursor = row.taskId;
      try {
        // Serialize cron restarts and re-read after settlement/callback races. updated_at fences
        // overlapping scans which observed the previous Workflow run's terminal status.
        const restarted = await client.begin(async (tx) => {
          const [lock] = await tx.unsafe<{ acquired: boolean }[]>(
            "SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired",
            [`generation-recovery:${row.taskId}`],
          );
          if (!lock?.acquired) return false;
          const [current] = await tx.unsafe<RecoveryRow[]>(
            `${RECOVERY_SELECT} WHERE task.id = $1`,
            [row.taskId],
          );
          if (!current || !canResume(current, now)) return false;
          if (
            current.updatedAtVersion !== row.updatedAtVersion ||
            current.updatedAt.getTime() > now.getTime() - RESTART_COOLDOWN_MS
          )
            return false;
          const instance = await workflow.get(current.workflowInstanceId!);
          const { status } = await instance.status();
          const terminal = status === "complete" || status === "errored" || status === "terminated";
          if (terminal && !instance.restart) throw new Error("workflow_restart_unavailable");
          // Bind the version as text so postgres.js does not truncate microseconds through Date.
          const claimed = await tx.unsafe(
            `UPDATE generation_tasks SET updated_at = $2::timestamptz
           WHERE id = $1 AND updated_at = $3::text::timestamptz RETURNING id`,
            [row.taskId, now.toISOString(), current.updatedAtVersion],
          );
          if (claimed.length !== 1 || !terminal) return false;
          await instance.restart!();
          return true;
        });
        if (restarted) summary.reconciled += 1;
        else summary.active += 1;
      } catch (error) {
        recordFailure(row.taskId, error);
      }
    }
  }
  return summary;
}
