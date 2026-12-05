import { IDEMPOTENT_DATABASE_WRITE, NO_RETRY_SIDE_EFFECT } from "../workflow/step-policy";
import {
  classifyPaymentNotificationError,
  PaymentNotificationPayloadError,
  PaymentNotificationStateError,
} from "./errors";
import type { sendFeishuPaymentNotification } from "./feishu";
import type { PaymentNotificationFence, PaymentNotificationStore } from "./store";
import type { PaymentNotificationWorkflowParams } from "./types";
import { parsePaymentNotificationWorkflowParams } from "./types";

export const PAYMENT_NOTIFICATION_RETRY_DELAYS_MS = [
  60_000,
  5 * 60_000,
  30 * 60_000,
  2 * 60 * 60_000,
  6 * 60 * 60_000,
] as const;

export const MAX_PAYMENT_NOTIFICATION_ATTEMPTS = PAYMENT_NOTIFICATION_RETRY_DELAYS_MS.length + 1;

export type PaymentNotificationOutcome = {
  notificationId: string;
  status: "sent" | "failed" | "missing";
  attemptCount?: number;
  errorCode?: string;
};

export type PaymentNotificationSender = (
  payload: Parameters<typeof sendFeishuPaymentNotification>[0]["payload"],
) => Promise<void>;

export interface PaymentNotificationStepRunner {
  do<T>(name: string, options: object, callback: () => Promise<T>): Promise<T>;
  sleep(name: string, duration: string | number): Promise<void>;
}

type SendStepResult =
  | { kind: "sent"; attemptCount: number }
  | { kind: "terminal"; status: "sent" | "failed" };

function outcome(
  notificationId: string,
  status: PaymentNotificationOutcome["status"],
  attemptCount?: number,
  errorCode?: string,
): PaymentNotificationOutcome {
  return {
    notificationId,
    status,
    ...(attemptCount === undefined ? {} : { attemptCount }),
    ...(errorCode ? { errorCode } : {}),
  };
}

async function markFailed(
  step: PaymentNotificationStepRunner,
  store: PaymentNotificationStore,
  fence: PaymentNotificationFence,
  errorCode: string,
): Promise<PaymentNotificationOutcome> {
  const result = await step.do(
    `payment-mark-failed-${fence.attemptCount}-${errorCode}`,
    IDEMPOTENT_DATABASE_WRITE,
    () => store.markFailed(fence, errorCode),
  );
  if (result.kind === "sent") return outcome(fence.notificationId, "sent", fence.attemptCount);
  return outcome(fence.notificationId, "failed", fence.attemptCount, errorCode);
}

export async function runPaymentNotificationWorkflow(
  payload: unknown,
  instanceId: string,
  step: PaymentNotificationStepRunner,
  store: PaymentNotificationStore,
  send: PaymentNotificationSender,
  parsePayload: (
    input: unknown,
  ) => PaymentNotificationWorkflowParams = parsePaymentNotificationWorkflowParams,
): Promise<PaymentNotificationOutcome> {
  const params = parsePayload(payload);
  if (params.notificationId !== instanceId) {
    throw new PaymentNotificationStateError("payment_notification_instance_id_mismatch");
  }

  let claimSequence = 0;
  let attemptRound = 0;
  while (attemptRound < MAX_PAYMENT_NOTIFICATION_ATTEMPTS) {
    claimSequence += 1;
    const claim = await step.do(`payment-claim-${claimSequence}`, IDEMPOTENT_DATABASE_WRITE, () =>
      store.claim(params.notificationId),
    );
    if (claim.kind === "missing") return outcome(params.notificationId, "missing");
    if (claim.kind === "terminal") {
      return outcome(params.notificationId, claim.status);
    }
    if (claim.kind === "not_due") {
      await step.sleep(`payment-wait-until-due-${claimSequence}`, claim.waitMs);
      continue;
    }

    attemptRound += 1;
    const fence = claim.fence;
    const prepared = await step.do(
      `payment-prepare-${fence.attemptCount}`,
      IDEMPOTENT_DATABASE_WRITE,
      () => store.prepare(fence),
    );
    if (prepared.kind === "terminal") {
      return outcome(params.notificationId, prepared.status, fence.attemptCount);
    }
    if (prepared.kind === "invalid_payload") {
      return markFailed(step, store, fence, "invalid_payload");
    }

    let sendResult: SendStepResult;
    try {
      sendResult = await step.do(
        `payment-send-${fence.attemptCount}`,
        NO_RETRY_SIDE_EFFECT,
        async () => {
          const current = await store.loadForSend(fence);
          if (current.kind === "terminal") {
            return { kind: "terminal", status: current.status };
          }
          if (current.kind === "invalid_payload") throw new PaymentNotificationPayloadError();
          await send(current.payload);
          const marked = await store.markSent(fence);
          if (marked.kind === "failed") {
            throw new PaymentNotificationStateError("payment_notification_sent_after_failure");
          }
          return marked.kind === "sent"
            ? { kind: "sent", attemptCount: fence.attemptCount }
            : { kind: "terminal", status: "sent" };
        },
      );
    } catch (error) {
      const classified = classifyPaymentNotificationError(error);
      if (classified.kind === "explicit_rejection") {
        if (fence.attemptCount >= MAX_PAYMENT_NOTIFICATION_ATTEMPTS) {
          return markFailed(step, store, fence, "feishu_rejected");
        }
        await step.do(`payment-requeue-${fence.attemptCount}`, IDEMPOTENT_DATABASE_WRITE, () =>
          store.requeue(
            fence,
            `feishu_rejected_${classified.code}`,
            PAYMENT_NOTIFICATION_RETRY_DELAYS_MS[fence.attemptCount - 1] ??
              PAYMENT_NOTIFICATION_RETRY_DELAYS_MS.at(-1)!,
          ),
        );
        await step.sleep(
          `payment-retry-wait-${fence.attemptCount}`,
          PAYMENT_NOTIFICATION_RETRY_DELAYS_MS[fence.attemptCount - 1] ??
            PAYMENT_NOTIFICATION_RETRY_DELAYS_MS.at(-1)!,
        );
        continue;
      }
      return markFailed(step, store, fence, classified.code);
    }

    if (sendResult.kind === "terminal") {
      return outcome(params.notificationId, sendResult.status, fence.attemptCount);
    }
    return outcome(params.notificationId, "sent", sendResult.attemptCount);
  }

  return outcome(params.notificationId, "failed", undefined, "retry_budget_exhausted");
}
