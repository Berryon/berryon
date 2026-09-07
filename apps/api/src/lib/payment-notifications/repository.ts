import { and, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { db } from "../../db";
import type * as schema from "../../db/schema";
import { paymentNotifications } from "../../db/schema";
import type { PaymentNotificationInput } from "./types";

export type PaymentNotificationRecord = typeof paymentNotifications.$inferSelect;
export type PaymentNotificationClaim = PaymentNotificationRecord & { status: "processing" };
export type PaymentNotificationClaimFence = Pick<PaymentNotificationClaim, "id" | "attemptCount">;

export type PaymentNotificationDatabase = Pick<
  PostgresJsDatabase<typeof schema>,
  "execute" | "insert" | "select" | "update"
>;

function resolveNow(now?: Date) {
  return now ?? new Date();
}

function sanitizeError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/\s+/g, " ").trim().slice(0, 500);
}

function byClaimFence(claim: PaymentNotificationClaimFence) {
  return and(
    eq(paymentNotifications.id, claim.id),
    eq(paymentNotifications.attemptCount, claim.attemptCount),
    eq(paymentNotifications.status, "processing"),
  );
}

export class PaymentNotificationRepository {
  constructor(private readonly database: PaymentNotificationDatabase = db) {}

  async findById(id: string): Promise<PaymentNotificationRecord | null> {
    const [notification] = await this.database
      .select()
      .from(paymentNotifications)
      .where(eq(paymentNotifications.id, id));
    return notification ?? null;
  }

  async enqueue(input: PaymentNotificationInput): Promise<{
    created: boolean;
    notification: PaymentNotificationRecord;
  }> {
    const [inserted] = await this.database
      .insert(paymentNotifications)
      .values(input)
      .onConflictDoNothing({ target: paymentNotifications.dedupeKey })
      .returning();
    if (inserted) {
      return { created: true, notification: inserted };
    }

    const [existing] = await this.database
      .select()
      .from(paymentNotifications)
      .where(eq(paymentNotifications.dedupeKey, input.dedupeKey));
    if (!existing) {
      throw new Error("Payment notification enqueue conflict could not be resolved");
    }
    return { created: false, notification: existing };
  }

  async claimNext(options: {
    now?: Date;
    staleAfterMs: number;
  }): Promise<PaymentNotificationClaim | null> {
    const now = resolveNow(options.now);
    const staleBefore = new Date(now.getTime() - options.staleAfterMs);
    const nowIso = now.toISOString();
    const staleBeforeIso = staleBefore.toISOString();
    const claimedRows = (await this.database.execute(sql`
      WITH candidate AS (
        SELECT id
        FROM "payment_notifications"
        WHERE
          (
            status = 'pending'
            AND next_attempt_at <= ${nowIso}::timestamptz
          )
          OR (
            status = 'processing'
            AND processing_started_at <= ${staleBeforeIso}::timestamptz
          )
        ORDER BY next_attempt_at ASC, created_at ASC, id ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      UPDATE "payment_notifications" AS notifications
      SET
        status = 'processing',
        attempt_count = notifications.attempt_count + 1,
        processing_started_at = ${nowIso}::timestamptz,
        updated_at = ${nowIso}::timestamptz
      FROM candidate
      WHERE notifications.id = candidate.id
      RETURNING notifications.id
    `)) as unknown as Array<{ id: string }>;

    const claimedId = claimedRows[0]?.id;
    if (!claimedId) return null;

    const [notification] = await this.database
      .select()
      .from(paymentNotifications)
      .where(eq(paymentNotifications.id, claimedId));
    if (!notification || notification.status !== "processing") return null;
    return notification as PaymentNotificationClaim;
  }

  async markSent(
    claim: PaymentNotificationClaimFence,
    options: { now?: Date } = {},
  ): Promise<PaymentNotificationRecord | null> {
    const now = resolveNow(options.now);
    const [notification] = await this.database
      .update(paymentNotifications)
      .set({
        status: "sent",
        sentAt: now,
        processingStartedAt: null,
        lastError: null,
        updatedAt: now,
      })
      .where(byClaimFence(claim))
      .returning();
    return notification ?? null;
  }

  async requeue(
    claim: PaymentNotificationClaimFence,
    options: { error: unknown; retryAfterMs: number; now?: Date },
  ): Promise<PaymentNotificationRecord | null> {
    const now = resolveNow(options.now);
    const [notification] = await this.database
      .update(paymentNotifications)
      .set({
        status: "pending",
        nextAttemptAt: new Date(now.getTime() + options.retryAfterMs),
        processingStartedAt: null,
        lastError: sanitizeError(options.error),
        updatedAt: now,
      })
      .where(byClaimFence(claim))
      .returning();
    return notification ?? null;
  }

  async markFailed(
    claim: PaymentNotificationClaimFence,
    options: { error: unknown; now?: Date },
  ): Promise<PaymentNotificationRecord | null> {
    const now = resolveNow(options.now);
    const [notification] = await this.database
      .update(paymentNotifications)
      .set({
        status: "failed",
        processingStartedAt: null,
        lastError: sanitizeError(options.error),
        updatedAt: now,
      })
      .where(byClaimFence(claim))
      .returning();
    return notification ?? null;
  }

  async purgeExpired(options: { sentBefore: Date; failedBefore: Date }): Promise<number> {
    const deletedRows = (await this.database.execute(sql`
      DELETE FROM "payment_notifications"
      WHERE
        (status = 'sent' AND sent_at < ${options.sentBefore.toISOString()}::timestamptz)
        OR (status = 'failed' AND updated_at < ${options.failedBefore.toISOString()}::timestamptz)
      RETURNING id
    `)) as unknown as Array<{ id: string }>;
    return deletedRows.length;
  }
}
