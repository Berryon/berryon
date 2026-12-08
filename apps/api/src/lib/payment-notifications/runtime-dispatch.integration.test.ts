import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { paymentNotifications } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import { enqueueStripePaymentNotification } from "./enqueue";
import { PaymentNotificationRepository } from "./repository";
import { dispatchPendingPaymentNotification } from "./runtime-dispatch";

const runtimeConfig = {
  GENERATION_RUNTIME_URL: "https://generation-runtime.example",
  GENERATION_RUNTIME_SERVICE_TOKEN: "payment-runtime-secret-that-is-only-a-test-token",
};

describe("payment notification runtime dispatch boundary", () => {
  it("does not call the runtime inside the business transaction and exposes an after-commit thunk", async () => {
    const account = await createTestUser({
      id: "payment-runtime-user",
      email: "runtime@example.com",
    });
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));

    const enqueued = await db.transaction((tx) =>
      enqueueStripePaymentNotification(
        tx,
        account.id,
        {
          stripeEventId: "evt_runtime_boundary",
          livemode: false,
          occurredAt: new Date("2026-08-18T00:00:00.000Z"),
        },
        {
          kind: "credit_purchase_succeeded",
          amount: 900,
          currency: "usd",
          packageId: "balance_topup",
          balanceMicroUsd: 10_000_000,
          stripeSessionId: "cs_runtime_boundary",
        },
      ),
    );

    expect(fetchImpl).not.toHaveBeenCalled();
    const result = await enqueued.afterCommit({ config: runtimeConfig, fetchImpl });

    expect(result).toEqual({ attempted: true, dispatched: true, httpStatus: 202 });
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [stored] = await db
      .select({ status: paymentNotifications.status })
      .from(paymentNotifications)
      .where(eq(paymentNotifications.id, enqueued.notification.id));
    expect(stored.status).toBe("pending");
  });

  it("leaves a pending row durable when immediate dispatch fails", async () => {
    const repository = new PaymentNotificationRepository();
    const { notification: inserted } = await repository.enqueue({
      dedupeKey: "stripe:evt_runtime_recovery:credit_purchase_succeeded",
      kind: "credit_purchase_succeeded",
      payload: {
        version: 1,
        kind: "credit_purchase_succeeded",
        livemode: false,
        userId: "payment-runtime-recovery-user",
        userEmail: "recovery@example.com",
        amount: 900,
        currency: "usd",
        packageId: "starter",
        planTier: null,
        billingInterval: null,
        credits: 1000,
        occurredAt: "2026-08-18T00:00:00.000Z",
        stripeEventId: "evt_runtime_recovery",
        stripeSessionId: "cs_runtime_recovery",
        stripeInvoiceId: null,
        stripeSubscriptionId: null,
      },
    });
    const fetchImpl = vi.fn().mockRejectedValue(new Error("runtime unavailable"));

    const result = await dispatchPendingPaymentNotification(inserted.id, {
      config: runtimeConfig,
      fetchImpl,
      warn: vi.fn(),
    });

    expect(result).toEqual({ attempted: true, dispatched: false, reason: "request_failed" });
    const [stored] = await db
      .select({ status: paymentNotifications.status })
      .from(paymentNotifications)
      .where(eq(paymentNotifications.id, inserted.id));
    expect(stored.status).toBe("pending");
  });
});
