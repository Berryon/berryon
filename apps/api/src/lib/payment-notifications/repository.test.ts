import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { paymentNotifications } from "../../db/schema";
import { PaymentNotificationRepository } from "./repository";
import type { PaymentNotificationInput } from "./types";

function notificationInput(dedupeKey: string): PaymentNotificationInput {
  return {
    dedupeKey,
    kind: "credit_purchase_succeeded",
    payload: {
      version: 1,
      kind: "credit_purchase_succeeded",
      livemode: false,
      userId: "user-1",
      userEmail: "owner@example.com",
      amount: 900,
      currency: "usd",
      packageId: "starter",
      planTier: null,
      billingInterval: null,
      credits: 1000,
      occurredAt: "2026-07-18T00:00:00.000Z",
      stripeEventId: "evt_1",
      stripeSessionId: "cs_1",
      stripeInvoiceId: null,
      stripeSubscriptionId: null,
    },
  };
}

describe("PaymentNotificationRepository", () => {
  it("enqueues one row for a dedupe key", async () => {
    const repository = new PaymentNotificationRepository();

    const first = await repository.enqueue(notificationInput("stripe:evt_1:credit"));
    const second = await repository.enqueue(notificationInput("stripe:evt_1:credit"));

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.notification.id).toBe(first.notification.id);
    expect(await db.select().from(paymentNotifications)).toHaveLength(1);
  });

  it("claims due rows in order and fences completion by attempt", async () => {
    const repository = new PaymentNotificationRepository();
    const first = await repository.enqueue(notificationInput("stripe:evt_1:first"));
    const second = await repository.enqueue(notificationInput("stripe:evt_1:second"));
    const now = new Date("2026-07-18T00:05:00.000Z");
    await db
      .update(paymentNotifications)
      .set({
        nextAttemptAt: new Date("2026-07-18T00:00:00.000Z"),
        createdAt: new Date("2026-07-18T00:00:00.000Z"),
      })
      .where(eq(paymentNotifications.id, first.notification.id));
    await db
      .update(paymentNotifications)
      .set({
        nextAttemptAt: new Date("2026-07-18T00:01:00.000Z"),
        createdAt: new Date("2026-07-18T00:01:00.000Z"),
      })
      .where(eq(paymentNotifications.id, second.notification.id));

    const claim = await repository.claimNext({ now, staleAfterMs: 60_000 });
    expect(claim).toMatchObject({
      id: first.notification.id,
      status: "processing",
      attemptCount: 1,
    });

    const sent = await repository.markSent(
      { id: claim!.id, attemptCount: claim!.attemptCount },
      { now },
    );
    expect(sent?.status).toBe("sent");

    const staleFence = await repository.markFailed(
      { id: claim!.id, attemptCount: 0 },
      { error: "late worker", now },
    );
    expect(staleFence).toBeNull();
  });

  it("reclaims stale processing rows without double-claiming active work", async () => {
    const repository = new PaymentNotificationRepository();
    const row = await repository.enqueue(notificationInput("stripe:evt_1:stale"));
    await db
      .update(paymentNotifications)
      .set({
        status: "processing",
        attemptCount: 1,
        processingStartedAt: new Date("2026-07-18T00:00:00.000Z"),
      })
      .where(eq(paymentNotifications.id, row.notification.id));

    const active = await repository.claimNext({
      now: new Date("2026-07-18T00:00:30.000Z"),
      staleAfterMs: 60_000,
    });
    expect(active).toBeNull();

    const reclaimed = await repository.claimNext({
      now: new Date("2026-07-18T00:02:00.000Z"),
      staleAfterMs: 60_000,
    });
    expect(reclaimed).toMatchObject({
      id: row.notification.id,
      status: "processing",
      attemptCount: 2,
    });
  });

  it("allows only one concurrent worker to claim a row", async () => {
    const repository = new PaymentNotificationRepository();
    const row = await repository.enqueue(notificationInput("stripe:evt_1:concurrent"));
    const now = new Date("2026-07-20T00:05:00.000Z");
    await db
      .update(paymentNotifications)
      .set({ nextAttemptAt: new Date("2026-07-20T00:00:00.000Z") })
      .where(eq(paymentNotifications.id, row.notification.id));

    const claims = await Promise.all([
      repository.claimNext({ now, staleAfterMs: 60_000 }),
      repository.claimNext({ now, staleAfterMs: 60_000 }),
    ]);

    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  it("schedules retries and records terminal failures with sanitized errors", async () => {
    const repository = new PaymentNotificationRepository();
    const row = await repository.enqueue(notificationInput("stripe:evt_1:retry"));
    const now = new Date("2026-07-18T00:05:00.000Z");
    await db
      .update(paymentNotifications)
      .set({ nextAttemptAt: new Date("2026-07-18T00:00:00.000Z") })
      .where(eq(paymentNotifications.id, row.notification.id));
    const claim = await repository.claimNext({ now, staleAfterMs: 60_000 });

    const retried = await repository.requeue(
      { id: claim!.id, attemptCount: claim!.attemptCount },
      { error: "temporary\nsecret detail", retryAfterMs: 60_000, now },
    );
    expect(retried).toMatchObject({
      status: "pending",
      lastError: "temporary secret detail",
      nextAttemptAt: new Date("2026-07-18T00:06:00.000Z"),
    });

    const secondClaim = await repository.claimNext({
      now: new Date("2026-07-18T00:06:00.000Z"),
      staleAfterMs: 60_000,
    });
    const failed = await repository.markFailed(
      { id: secondClaim!.id, attemptCount: secondClaim!.attemptCount },
      { error: "permanent failure", now: new Date("2026-07-18T00:06:00.000Z") },
    );

    expect(failed).toMatchObject({ status: "failed", lastError: "permanent failure" });
    const [stored] = await db
      .select()
      .from(paymentNotifications)
      .where(
        and(
          eq(paymentNotifications.id, row.notification.id),
          eq(paymentNotifications.status, "failed"),
        ),
      );
    expect(stored).toBeDefined();
  });

  it("purges sent rows after 30 days and failed rows after 90 days", async () => {
    const repository = new PaymentNotificationRepository();
    const oldSent = await repository.enqueue(notificationInput("stripe:evt_1:old-sent"));
    const oldFailed = await repository.enqueue(notificationInput("stripe:evt_1:old-failed"));
    const recentSent = await repository.enqueue(notificationInput("stripe:evt_1:recent-sent"));
    await db
      .update(paymentNotifications)
      .set({ status: "sent", sentAt: new Date("2026-06-01T00:00:00.000Z") })
      .where(eq(paymentNotifications.id, oldSent.notification.id));
    await db
      .update(paymentNotifications)
      .set({ status: "failed", updatedAt: new Date("2026-04-01T00:00:00.000Z") })
      .where(eq(paymentNotifications.id, oldFailed.notification.id));
    await db
      .update(paymentNotifications)
      .set({ status: "sent", sentAt: new Date("2026-07-17T00:00:00.000Z") })
      .where(eq(paymentNotifications.id, recentSent.notification.id));

    const deleted = await repository.purgeExpired({
      sentBefore: new Date("2026-06-18T00:00:00.000Z"),
      failedBefore: new Date("2026-04-19T00:00:00.000Z"),
    });

    expect(deleted).toBe(2);
    const remaining = await db.select().from(paymentNotifications);
    expect(remaining.map((row) => row.dedupeKey)).toEqual(["stripe:evt_1:recent-sent"]);
  });
});
