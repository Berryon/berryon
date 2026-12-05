import { describe, expect, it, vi } from "vitest";
import {
  PaymentNotificationExplicitRejectionError,
  PaymentNotificationTransportAmbiguityError,
} from "./errors";
import {
  MAX_PAYMENT_NOTIFICATION_ATTEMPTS,
  PAYMENT_NOTIFICATION_RETRY_DELAYS_MS,
  type PaymentNotificationOutcome,
  runPaymentNotificationWorkflow,
} from "./run";
import type {
  PaymentNotificationFence,
  PaymentNotificationMutationResult,
  PaymentNotificationPayloadResult,
  PaymentNotificationPrepareResult,
  PaymentNotificationStore,
} from "./store";
import type { PaymentNotificationPayload } from "./types";
import { parsePaymentNotificationWorkflowParams } from "./types";

const NOTIFICATION_ID = "00000000-0000-4000-8000-000000000401";

const notificationPayload: PaymentNotificationPayload = {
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
};

class StepHarness {
  readonly calls: Array<{ kind: "do" | "sleep"; name: string; duration?: number }> = [];
  private readonly outputs = new Map<string, unknown>();

  async do<T>(name: string, _options: object, callback: () => Promise<T>): Promise<T> {
    const cached = this.outputs.get(name);
    if (this.outputs.has(name)) {
      this.calls.push({ kind: "do", name });
      return cached as T;
    }
    const output = await callback();
    this.outputs.set(name, output);
    this.calls.push({ kind: "do", name });
    return output;
  }

  async sleep(name: string, duration: string | number) {
    this.calls.push({ kind: "sleep", name, duration: Number(duration) });
  }

  replay<T>(run: () => Promise<T>) {
    return run();
  }

  sleeps() {
    return this.calls.filter((call) => call.kind === "sleep");
  }
}

class InMemoryPaymentStore implements PaymentNotificationStore {
  state: "pending" | "processing" | "sent" | "failed" = "pending";
  attemptCount = 0;
  nextAttemptAt = 0;
  readonly requeueCalls: Array<{ fence: PaymentNotificationFence; errorCode: string }> = [];
  readonly failedCalls: string[] = [];
  readonly sentCalls: PaymentNotificationFence[] = [];

  async claim(notificationId: string) {
    if (this.state === "sent" || this.state === "failed") {
      return { kind: "terminal" as const, status: this.state };
    }
    if (this.state === "processing") {
      return {
        kind: "claimed" as const,
        fence: { notificationId, attemptCount: this.attemptCount },
      };
    }
    this.state = "processing";
    this.attemptCount += 1;
    return {
      kind: "claimed" as const,
      fence: { notificationId, attemptCount: this.attemptCount },
    };
  }

  async prepare(_fence: PaymentNotificationFence): Promise<PaymentNotificationPrepareResult> {
    if (this.state === "sent" || this.state === "failed") {
      return { kind: "terminal", status: this.state };
    }
    return { kind: "ready" };
  }

  async loadForSend(_fence: PaymentNotificationFence): Promise<PaymentNotificationPayloadResult> {
    if (this.state === "sent" || this.state === "failed") {
      return { kind: "terminal", status: this.state };
    }
    return { kind: "ready", payload: notificationPayload };
  }

  async markSent(fence: PaymentNotificationFence): Promise<PaymentNotificationMutationResult> {
    if (this.state === "sent") return { kind: "sent", status: "sent" };
    if (this.state === "failed") return { kind: "failed", status: "failed" };
    this.state = "sent";
    this.sentCalls.push(fence);
    return { kind: "sent", status: "sent" };
  }

  async requeue(
    fence: PaymentNotificationFence,
    errorCode: string,
    _retryAfterMs: number,
  ): Promise<PaymentNotificationMutationResult> {
    this.state = "pending";
    this.nextAttemptAt = 0;
    this.requeueCalls.push({ fence, errorCode });
    return { kind: "pending", status: "pending" };
  }

  async markFailed(
    _fence: PaymentNotificationFence,
    errorCode: string,
  ): Promise<PaymentNotificationMutationResult> {
    if (this.state === "sent") return { kind: "sent", status: "sent" };
    this.state = "failed";
    this.failedCalls.push(errorCode);
    return { kind: "failed", status: "failed" };
  }
}

async function run(
  store: InMemoryPaymentStore,
  send: (payload: PaymentNotificationPayload) => Promise<void>,
  harness = new StepHarness(),
): Promise<{ outcome: PaymentNotificationOutcome; harness: StepHarness }> {
  const outcome = await runPaymentNotificationWorkflow(
    { notificationId: NOTIFICATION_ID, schemaVersion: 1 },
    NOTIFICATION_ID,
    harness,
    store,
    send,
  );
  return { outcome, harness };
}

describe("PaymentNotificationWorkflow golden scenarios", () => {
  it("requires schemaVersion in the Workflow payload and rejects the dispatch envelope", () => {
    expect(() =>
      parsePaymentNotificationWorkflowParams({
        notificationId: NOTIFICATION_ID,
        workflowInstanceId: NOTIFICATION_ID,
      }),
    ).toThrow();
    expect(
      parsePaymentNotificationWorkflowParams({
        notificationId: NOTIFICATION_ID,
        schemaVersion: 1,
      }),
    ).toEqual({ notificationId: NOTIFICATION_ID, schemaVersion: 1 });
  });

  it("sends once and fences markSent", async () => {
    const store = new InMemoryPaymentStore();
    const send = vi.fn().mockResolvedValue(undefined);

    const result = await run(store, send);

    expect(result.outcome).toMatchObject({ notificationId: NOTIFICATION_ID, status: "sent" });
    expect(send).toHaveBeenCalledOnce();
    expect(store.sentCalls).toHaveLength(1);
  });

  it("treats a duplicate terminal replay as harmless", async () => {
    const store = new InMemoryPaymentStore();
    const send = vi.fn().mockResolvedValue(undefined);
    await run(store, send);

    const replay = await run(store, send);

    expect(replay.outcome).toMatchObject({ status: "sent" });
    expect(send).toHaveBeenCalledOnce();
  });

  it("requeues clear rejection responses with the existing delays and succeeds on a new attempt", async () => {
    const store = new InMemoryPaymentStore();
    const send = vi
      .fn<(payload: PaymentNotificationPayload) => Promise<void>>()
      .mockRejectedValueOnce(new PaymentNotificationExplicitRejectionError("http", 400))
      .mockResolvedValueOnce(undefined);

    const result = await run(store, send);

    expect(result.outcome).toMatchObject({ status: "sent", attemptCount: 2 });
    expect(send).toHaveBeenCalledTimes(2);
    expect(store.requeueCalls).toEqual([
      {
        fence: { notificationId: NOTIFICATION_ID, attemptCount: 1 },
        errorCode: "feishu_rejected_400",
      },
    ]);
    expect(result.harness.sleeps()).toEqual([
      { kind: "sleep", name: "payment-retry-wait-1", duration: 60_000 },
    ]);
  });

  it("persists transport ambiguity as failed and never resends it", async () => {
    const store = new InMemoryPaymentStore();
    const send = vi
      .fn<(payload: PaymentNotificationPayload) => Promise<void>>()
      .mockRejectedValue(new PaymentNotificationTransportAmbiguityError("timeout"));

    const first = await run(store, send);
    const replay = await run(store, send);

    expect(first.outcome).toMatchObject({ status: "failed", errorCode: "timeout" });
    expect(replay.outcome).toMatchObject({ status: "failed" });
    expect(send).toHaveBeenCalledOnce();
    expect(store.requeueCalls).toHaveLength(0);
    expect(store.failedCalls).toEqual(["timeout"]);
  });

  it("does not exceed the six-attempt rejection budget", async () => {
    const store = new InMemoryPaymentStore();
    const send = vi
      .fn<(payload: PaymentNotificationPayload) => Promise<void>>()
      .mockRejectedValue(new PaymentNotificationExplicitRejectionError("http", 400));

    const result = await run(store, send);

    expect(result.outcome).toMatchObject({ status: "failed", errorCode: "feishu_rejected" });
    expect(send).toHaveBeenCalledTimes(MAX_PAYMENT_NOTIFICATION_ATTEMPTS);
    expect(store.requeueCalls).toHaveLength(MAX_PAYMENT_NOTIFICATION_ATTEMPTS - 1);
  });
});
