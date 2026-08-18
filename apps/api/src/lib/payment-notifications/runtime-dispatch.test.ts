import { describe, expect, it, vi } from "vitest";
import type { PaymentNotificationRecord } from "./repository";
import {
  PAYMENT_RUNTIME_DISPATCH_TIMEOUT_MS,
  dispatchPendingPaymentNotification,
} from "./runtime-dispatch";

const runtimeConfig = {
  GENERATION_RUNTIME_URL: "https://generation-runtime.example",
  GENERATION_RUNTIME_SERVICE_TOKEN: "payment-runtime-secret-that-must-not-be-logged",
};

function notification(
  overrides: Partial<PaymentNotificationRecord> = {},
): PaymentNotificationRecord {
  const now = new Date("2026-08-18T00:00:00.000Z");
  return {
    id: "46a056ee-a5f6-4c07-a3f4-2e267ad62517",
    dedupeKey: "stripe:evt_payment:credit_purchase_succeeded",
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
      occurredAt: now.toISOString(),
      stripeEventId: "evt_payment",
      stripeSessionId: "cs_payment",
      stripeInvoiceId: null,
      stripeSubscriptionId: null,
    },
    status: "pending",
    attemptCount: 0,
    nextAttemptAt: now,
    processingStartedAt: null,
    lastError: null,
    sentAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function repository(row: PaymentNotificationRecord | null = notification()) {
  return { findById: vi.fn().mockResolvedValue(row) };
}

describe("payment notification runtime dispatch", () => {
  it("uses the shared runtime with the notification id as both identities", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    const warn = vi.fn();

    const result = await dispatchPendingPaymentNotification(notification().id, {
      config: runtimeConfig,
      repository: repository(),
      fetchImpl,
      warn,
    });

    expect(result).toEqual({ attempted: true, dispatched: true, httpStatus: 202 });
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, request] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("https://generation-runtime.example/internal/payment-dispatch");
    expect(request).toMatchObject({
      method: "POST",
      headers: {
        authorization: `Bearer ${runtimeConfig.GENERATION_RUNTIME_SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
    });
    expect(JSON.parse(request.body as string)).toEqual({
      notificationId: notification().id,
      workflowInstanceId: notification().id,
    });
    expect(request.signal).toBeInstanceOf(AbortSignal);
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not dispatch missing or terminal rows", async () => {
    const fetchImpl = vi.fn();
    const warn = vi.fn();

    await expect(
      dispatchPendingPaymentNotification("missing", {
        repository: repository(null),
        config: runtimeConfig,
        fetchImpl,
        warn,
      }),
    ).resolves.toEqual({ attempted: false, reason: "notification_not_found" });

    await expect(
      dispatchPendingPaymentNotification(notification().id, {
        repository: repository(notification({ status: "sent" })),
        config: runtimeConfig,
        fetchImpl,
        warn,
      }),
    ).resolves.toEqual({ attempted: false, reason: "notification_not_pending" });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("turns missing configuration into a structured warning without secrets", async () => {
    const warn = vi.fn();
    const result = await dispatchPendingPaymentNotification(notification().id, {
      repository: repository(),
      config: {
        GENERATION_RUNTIME_URL: undefined,
        GENERATION_RUNTIME_SERVICE_TOKEN: runtimeConfig.GENERATION_RUNTIME_SERVICE_TOKEN,
      },
      warn,
    });

    expect(result).toEqual({ attempted: false, reason: "missing_configuration" });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(
      runtimeConfig.GENERATION_RUNTIME_SERVICE_TOKEN,
    );
    expect(JSON.stringify(warn.mock.calls)).not.toContain(runtimeConfig.GENERATION_RUNTIME_URL);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("owner@example.com");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("stripeSessionId");
  });

  it("contains HTTP failures and never logs response bodies", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: runtimeConfig.GENERATION_RUNTIME_SERVICE_TOKEN,
          email: "owner@example.com",
        }),
        { status: 503 },
      ),
    );
    const warn = vi.fn();

    await expect(
      dispatchPendingPaymentNotification(notification().id, {
        repository: repository(),
        config: runtimeConfig,
        fetchImpl,
        warn,
      }),
    ).resolves.toEqual({
      attempted: true,
      dispatched: false,
      reason: "http_error",
      httpStatus: 503,
    });

    expect(JSON.stringify(warn.mock.calls)).not.toContain(
      runtimeConfig.GENERATION_RUNTIME_SERVICE_TOKEN,
    );
    expect(JSON.stringify(warn.mock.calls)).not.toContain("owner@example.com");
    expect(JSON.stringify(warn.mock.calls)).not.toContain(runtimeConfig.GENERATION_RUNTIME_URL);
  });

  it("contains timeout and request failures without throwing", async () => {
    const warn = vi.fn();
    const timeoutFetch = vi.fn().mockRejectedValue(new DOMException("secret", "TimeoutError"));
    const requestFetch = vi.fn().mockRejectedValue(new Error("email@example.com"));

    await expect(
      dispatchPendingPaymentNotification(notification().id, {
        repository: repository(),
        config: runtimeConfig,
        fetchImpl: timeoutFetch,
        warn,
      }),
    ).resolves.toEqual({ attempted: true, dispatched: false, reason: "timeout" });

    await expect(
      dispatchPendingPaymentNotification(notification().id, {
        repository: repository(),
        config: runtimeConfig,
        fetchImpl: requestFetch,
        warn,
      }),
    ).resolves.toEqual({ attempted: true, dispatched: false, reason: "request_failed" });

    expect(PAYMENT_RUNTIME_DISPATCH_TIMEOUT_MS).toBe(1_500);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("email@example.com");
  });
});
