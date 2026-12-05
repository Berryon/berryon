import type { PostgresClient } from "../outbox/repository";
import {
  dispatchPaymentNotificationWorkflow,
  type PaymentNotificationWorkflowBindingLike,
} from "./dispatch";

export const PAYMENT_NOTIFICATION_RECOVERY_BATCH_SIZE = 100;
export const PAYMENT_NOTIFICATION_STALE_AFTER_MS = 60_000;
export const PAYMENT_NOTIFICATION_SENT_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;
export const PAYMENT_NOTIFICATION_FAILED_RETENTION_MS = 90 * 24 * 60 * 60 * 1_000;

export type PaymentNotificationStatus = "pending" | "processing" | "sent" | "failed";

export type PaymentNotificationRecoveryRow = {
  id: string;
  status: PaymentNotificationStatus;
  nextAttemptAt: Date | string;
  processingStartedAt: Date | string | null;
  createdAt: Date | string;
};

export type PaymentNotificationInvalidInstance = {
  notificationId: string;
  status: string;
};

export type PaymentNotificationDispatchFailure = {
  notificationId: string;
  error: string;
};

export type PaymentNotificationRecoverySummary = {
  scanned: number;
  created: number;
  duplicates: number;
  invalidInstances: PaymentNotificationInvalidInstance[];
  dispatchFailures: PaymentNotificationDispatchFailure[];
  purged: number;
};

export type PaymentNotificationRecoveryOptions = {
  now?: Date;
  batchSize?: number;
  staleAfterMs?: number;
};

type RecoverySqlClient = Pick<PostgresClient, "unsafe">;

function asDate(value: Date | string | null): Date | null {
  if (value === null) return null;
  return value instanceof Date ? value : new Date(value);
}

function boundedError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/\s+/g, " ").trim().slice(0, 500) || "unknown error";
}

function normalizeBatchSize(value: number | undefined): number {
  if (!Number.isFinite(value)) return PAYMENT_NOTIFICATION_RECOVERY_BATCH_SIZE;
  return Math.max(1, Math.min(500, Math.floor(value ?? PAYMENT_NOTIFICATION_RECOVERY_BATCH_SIZE)));
}

function normalizeDuration(value: number | undefined, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value ?? fallback));
}

function workflowStatus(status: Record<string, unknown>): string {
  return typeof status.status === "string" ? status.status : "unknown";
}

function isInvalidWorkflowInstance(status: Record<string, unknown>): boolean {
  const value = workflowStatus(status);
  return (
    value === "complete" || value === "errored" || value === "terminated" || value === "unknown"
  );
}

export function isRecoverablePaymentNotification(
  row: PaymentNotificationRecoveryRow,
  now: Date,
  staleAfterMs = PAYMENT_NOTIFICATION_STALE_AFTER_MS,
): boolean {
  if (row.status === "pending") {
    const nextAttemptAt = asDate(row.nextAttemptAt);
    return nextAttemptAt !== null && nextAttemptAt.getTime() <= now.getTime();
  }

  if (row.status !== "processing") return false;

  const processingStartedAt = asDate(row.processingStartedAt);
  return (
    processingStartedAt !== null &&
    processingStartedAt.getTime() <=
      now.getTime() - normalizeDuration(staleAfterMs, PAYMENT_NOTIFICATION_STALE_AFTER_MS)
  );
}

export async function findRecoverablePaymentNotifications(
  client: RecoverySqlClient,
  options: PaymentNotificationRecoveryOptions = {},
): Promise<readonly PaymentNotificationRecoveryRow[]> {
  const now = options.now ?? new Date();
  const staleAfterMs = normalizeDuration(options.staleAfterMs, PAYMENT_NOTIFICATION_STALE_AFTER_MS);
  const batchSize = normalizeBatchSize(options.batchSize);
  const staleBefore = new Date(now.getTime() - staleAfterMs);
  return client.unsafe<PaymentNotificationRecoveryRow[]>(
    `SELECT
       id,
       status,
       next_attempt_at AS "nextAttemptAt",
       processing_started_at AS "processingStartedAt",
       created_at AS "createdAt"
     FROM payment_notifications
     WHERE
       (
         status = 'pending'
         AND next_attempt_at <= $1::timestamptz
       )
       OR (
         status = 'processing'
         AND processing_started_at <= $2::timestamptz
       )
     ORDER BY next_attempt_at ASC, created_at ASC, id ASC
     LIMIT $3::integer`,
    [now.toISOString(), staleBefore.toISOString(), batchSize],
  );
}

export async function purgePaymentNotificationRetention(
  client: RecoverySqlClient,
  now = new Date(),
): Promise<number> {
  const sentBefore = new Date(now.getTime() - PAYMENT_NOTIFICATION_SENT_RETENTION_MS);
  const failedBefore = new Date(now.getTime() - PAYMENT_NOTIFICATION_FAILED_RETENTION_MS);
  const rows = await client.unsafe<Array<{ id: string }>>(
    `DELETE FROM payment_notifications
     WHERE
       (status = 'sent' AND sent_at < $1::timestamptz)
       OR (status = 'failed' AND updated_at < $2::timestamptz)
     RETURNING id`,
    [sentBefore.toISOString(), failedBefore.toISOString()],
  );
  return rows.length;
}

async function markInvalidWorkflowInstanceFailed(
  client: RecoverySqlClient,
  notificationId: string,
  workflowInstanceStatus: string,
): Promise<void> {
  await client.unsafe(
    `UPDATE payment_notifications
     SET status = 'failed',
         processing_started_at = NULL,
         last_error = $1,
         updated_at = NOW()
     WHERE id = $2 AND status IN ('pending', 'processing')`,
    [`workflow_instance_${workflowInstanceStatus}`.slice(0, 500), notificationId],
  );
}

export async function recoverPaymentNotifications(
  client: RecoverySqlClient,
  workflow: PaymentNotificationWorkflowBindingLike,
  options: PaymentNotificationRecoveryOptions = {},
): Promise<PaymentNotificationRecoverySummary> {
  const now = options.now ?? new Date();
  const rows = await findRecoverablePaymentNotifications(client, options);
  const summary: PaymentNotificationRecoverySummary = {
    scanned: rows.length,
    created: 0,
    duplicates: 0,
    invalidInstances: [],
    dispatchFailures: [],
    purged: 0,
  };

  for (const row of rows) {
    try {
      const result = await dispatchPaymentNotificationWorkflow(workflow, row.id);
      if (result.kind === "created") {
        summary.created += 1;
      } else {
        summary.duplicates += 1;
        if (isInvalidWorkflowInstance(result.existingStatus)) {
          const status = workflowStatus(result.existingStatus);
          summary.invalidInstances.push({
            notificationId: row.id,
            status,
          });
          await markInvalidWorkflowInstanceFailed(client, row.id, status);
        }
      }
    } catch (error) {
      summary.dispatchFailures.push({ notificationId: row.id, error: boundedError(error) });
    }
  }

  summary.purged = await purgePaymentNotificationRetention(client, now);
  return summary;
}
