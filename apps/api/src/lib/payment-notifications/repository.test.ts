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

  it("finds a notification by id for runtime dispatch", async () => {
    const repository = new PaymentNotificationRepository();
    const enqueued = await repository.enqueue(notificationInput("stripe:evt_1:lookup"));

    await expect(repository.findById(enqueued.notification.id)).resolves.toMatchObject({
      id: enqueued.notification.id,
      status: "pending",
    });
    await expect(repository.findById("00000000-0000-0000-0000-000000000000")).resolves.toBeNull();
  });
});
