import { createHyperdriveClient, type PostgresClient } from "../outbox/repository";
import { PaymentNotificationPayloadError, PaymentNotificationStateError } from "./errors";
import { type PaymentNotificationPayload, paymentNotificationPayloadSchema } from "./types";

const PAYMENT_NOTIFICATION_COLUMNS = `
  id, dedupe_key AS "dedupeKey", kind, payload, status,
  attempt_count AS "attemptCount", next_attempt_at AS "nextAttemptAt",
  processing_started_at AS "processingStartedAt", last_error AS "lastError",
  sent_at AS "sentAt", created_at AS "createdAt", updated_at AS "updatedAt"
`;

type PaymentNotificationRow = {
  id: string;
  dedupeKey: string;
  kind: string;
  payload: unknown;
  status: "pending" | "processing" | "sent" | "failed";
  attemptCount: number;
  nextAttemptAt: Date | string;
  processingStartedAt: Date | string | null;
  lastError: string | null;
  sentAt: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
};

export type PaymentNotificationFence = {
  notificationId: string;
  attemptCount: number;
};

export type PaymentNotificationClaimResult =
  | { kind: "missing" }
  | { kind: "not_due"; waitMs: number }
  | { kind: "claimed"; fence: PaymentNotificationFence }
  | { kind: "terminal"; status: "sent" | "failed" };

export type PaymentNotificationPrepareResult =
  | { kind: "ready" }
  | { kind: "invalid_payload" }
  | { kind: "terminal"; status: "sent" | "failed" };

export type PaymentNotificationPayloadResult =
  | { kind: "ready"; payload: PaymentNotificationPayload }
  | { kind: "invalid_payload" }
  | { kind: "terminal"; status: "sent" | "failed" };

export type PaymentNotificationMutationResult =
  | { kind: "sent"; status: "sent" }
  | { kind: "failed"; status: "failed" }
  | { kind: "pending"; status: "pending" };

export interface PaymentNotificationStore {
  claim(notificationId: string): Promise<PaymentNotificationClaimResult>;
  prepare(fence: PaymentNotificationFence): Promise<PaymentNotificationPrepareResult>;
  loadForSend(fence: PaymentNotificationFence): Promise<PaymentNotificationPayloadResult>;
  markSent(fence: PaymentNotificationFence): Promise<PaymentNotificationMutationResult>;
  requeue(
    fence: PaymentNotificationFence,
    errorCode: string,
    retryAfterMs: number,
  ): Promise<PaymentNotificationMutationResult>;
  markFailed(
    fence: PaymentNotificationFence,
    errorCode: string,
  ): Promise<PaymentNotificationMutationResult>;
}

export type PaymentNotificationClientFactory = () => PostgresClient;

function asDate(value: Date | string) {
  return value instanceof Date ? value : new Date(value);
}

function terminalResult(
  row: PaymentNotificationRow,
): { kind: "terminal"; status: "sent" | "failed" } | null {
  return row.status === "sent" || row.status === "failed"
    ? { kind: "terminal", status: row.status }
    : null;
}

function parsePayload(row: PaymentNotificationRow): PaymentNotificationPayload {
  const parsed = paymentNotificationPayloadSchema.safeParse(row.payload);
  if (!parsed.success) throw new PaymentNotificationPayloadError();
  return parsed.data;
}

function assertFence(row: PaymentNotificationRow, fence: PaymentNotificationFence) {
  if (row.status !== "processing" || row.attemptCount !== fence.attemptCount) {
    throw new PaymentNotificationStateError("payment_notification_attempt_fence_lost");
  }
}

export class PostgresPaymentNotificationStore implements PaymentNotificationStore {
  private readonly createClient: PaymentNotificationClientFactory;

  constructor(source: string | PaymentNotificationClientFactory) {
    this.createClient = typeof source === "string" ? () => createHyperdriveClient(source) : source;
  }

  private async withClient<T>(work: (client: PostgresClient) => Promise<T>): Promise<T> {
    const client = this.createClient();
    try {
      return await work(client);
    } finally {
      try {
        await client.end({ timeout: 1 });
      } catch {
        // Cleanup must not replace a committed workflow result.
      }
    }
  }

  private transaction<T>(
    client: PostgresClient,
    work: (query: PostgresClient) => Promise<T>,
  ): Promise<T> {
    return client.begin((transaction) =>
      work(transaction as unknown as PostgresClient),
    ) as unknown as Promise<T>;
  }

  private select(
    query: PostgresClient,
    notificationId: string,
    lock: boolean,
  ): Promise<PaymentNotificationRow[]> {
    return query.unsafe<PaymentNotificationRow[]>(
      `SELECT ${PAYMENT_NOTIFICATION_COLUMNS}
       FROM payment_notifications
       WHERE id = $1${lock ? " FOR UPDATE" : ""}`,
      [notificationId],
    );
  }

  private selectFence(
    query: PostgresClient,
    fence: PaymentNotificationFence,
  ): Promise<PaymentNotificationRow[]> {
    return query.unsafe<PaymentNotificationRow[]>(
      `SELECT ${PAYMENT_NOTIFICATION_COLUMNS}
       FROM payment_notifications
       WHERE id = $1
       FOR UPDATE`,
      [fence.notificationId],
    );
  }

  async claim(notificationId: string): Promise<PaymentNotificationClaimResult> {
    return this.withClient((client) =>
      this.transaction(client, async (query) => {
        const row = (await this.select(query, notificationId, true))[0];
        if (!row) return { kind: "missing" };

        const terminal = terminalResult(row);
        if (terminal) return terminal;

        if (row.status === "processing") {
          return {
            kind: "claimed",
            fence: { notificationId: row.id, attemptCount: row.attemptCount },
          };
        }

        const dueAt = asDate(row.nextAttemptAt).getTime();
        const waitMs = dueAt - Date.now();
        if (waitMs > 0) return { kind: "not_due", waitMs };

        const updated = await query.unsafe<PaymentNotificationRow[]>(
          `UPDATE payment_notifications
           SET status = 'processing',
               attempt_count = attempt_count + 1,
               processing_started_at = NOW(),
               updated_at = NOW()
           WHERE id = $1 AND status = 'pending'
           RETURNING ${PAYMENT_NOTIFICATION_COLUMNS}`,
          [notificationId],
        );
        const claimed = updated[0];
        if (!claimed) throw new PaymentNotificationStateError("payment_notification_claim_lost");
        return {
          kind: "claimed",
          fence: { notificationId: claimed.id, attemptCount: claimed.attemptCount },
        };
      }),
    );
  }

  async prepare(fence: PaymentNotificationFence): Promise<PaymentNotificationPrepareResult> {
    return this.withClient((client) =>
      this.transaction(client, async (query) => {
        const row = (await this.selectFence(query, fence))[0];
        if (!row) throw new PaymentNotificationStateError("payment_notification_not_found");
        const terminal = terminalResult(row);
        if (terminal) return terminal;
        assertFence(row, fence);
        try {
          parsePayload(row);
          return { kind: "ready" };
        } catch (error) {
          if (error instanceof PaymentNotificationPayloadError) {
            return { kind: "invalid_payload" };
          }
          throw error;
        }
      }),
    );
  }

  async loadForSend(fence: PaymentNotificationFence): Promise<PaymentNotificationPayloadResult> {
    return this.withClient((client) =>
      this.transaction(client, async (query) => {
        const row = (await this.selectFence(query, fence))[0];
        if (!row) throw new PaymentNotificationStateError("payment_notification_not_found");
        const terminal = terminalResult(row);
        if (terminal) return terminal;
        assertFence(row, fence);
        try {
          return { kind: "ready", payload: parsePayload(row) };
        } catch (error) {
          if (error instanceof PaymentNotificationPayloadError) {
            return { kind: "invalid_payload" };
          }
          throw error;
        }
      }),
    );
  }

  async markSent(fence: PaymentNotificationFence): Promise<PaymentNotificationMutationResult> {
    return this.withClient((client) =>
      this.transaction(client, async (query) => {
        const row = (await this.selectFence(query, fence))[0];
        if (!row) throw new PaymentNotificationStateError("payment_notification_not_found");
        if (row.status === "sent") return { kind: "sent", status: "sent" };
        if (row.status === "failed") return { kind: "failed", status: "failed" };
        assertFence(row, fence);
        const updated = await query.unsafe<PaymentNotificationRow[]>(
          `UPDATE payment_notifications
           SET status = 'sent', sent_at = NOW(), processing_started_at = NULL,
               last_error = NULL, updated_at = NOW()
           WHERE id = $1 AND status = 'processing' AND attempt_count = $2
           RETURNING ${PAYMENT_NOTIFICATION_COLUMNS}`,
          [fence.notificationId, fence.attemptCount],
        );
        if (!updated[0])
          throw new PaymentNotificationStateError("payment_notification_mark_sent_lost");
        return { kind: "sent", status: "sent" };
      }),
    );
  }

  async requeue(
    fence: PaymentNotificationFence,
    errorCode: string,
    retryAfterMs: number,
  ): Promise<PaymentNotificationMutationResult> {
    return this.withClient((client) =>
      this.transaction(client, async (query) => {
        const row = (await this.selectFence(query, fence))[0];
        if (!row) throw new PaymentNotificationStateError("payment_notification_not_found");
        if (row.status === "sent") return { kind: "sent", status: "sent" };
        if (row.status === "failed") return { kind: "failed", status: "failed" };
        if (row.status === "pending" && row.attemptCount === fence.attemptCount) {
          return { kind: "pending", status: "pending" };
        }
        assertFence(row, fence);
        const updated = await query.unsafe<PaymentNotificationRow[]>(
          `UPDATE payment_notifications
           SET status = 'pending',
               next_attempt_at = NOW() + ($1 * INTERVAL '1 millisecond'),
               processing_started_at = NULL,
               last_error = $2,
               updated_at = NOW()
           WHERE id = $3 AND status = 'processing' AND attempt_count = $4
           RETURNING ${PAYMENT_NOTIFICATION_COLUMNS}`,
          [retryAfterMs, errorCode, fence.notificationId, fence.attemptCount],
        );
        if (!updated[0])
          throw new PaymentNotificationStateError("payment_notification_requeue_lost");
        return { kind: "pending", status: "pending" };
      }),
    );
  }

  async markFailed(
    fence: PaymentNotificationFence,
    errorCode: string,
  ): Promise<PaymentNotificationMutationResult> {
    return this.withClient((client) =>
      this.transaction(client, async (query) => {
        const row = (await this.selectFence(query, fence))[0];
        if (!row) throw new PaymentNotificationStateError("payment_notification_not_found");
        if (row.status === "failed") return { kind: "failed", status: "failed" };
        if (row.status === "sent") return { kind: "sent", status: "sent" };
        assertFence(row, fence);
        const updated = await query.unsafe<PaymentNotificationRow[]>(
          `UPDATE payment_notifications
           SET status = 'failed', processing_started_at = NULL,
               last_error = $1, updated_at = NOW()
           WHERE id = $2 AND status = 'processing' AND attempt_count = $3
           RETURNING ${PAYMENT_NOTIFICATION_COLUMNS}`,
          [errorCode, fence.notificationId, fence.attemptCount],
        );
        if (!updated[0])
          throw new PaymentNotificationStateError("payment_notification_mark_failed_lost");
        return { kind: "failed", status: "failed" };
      }),
    );
  }
}
