import type { Env } from "../../env";
import { env } from "../../env";
import { appLogger } from "../logger";
import { type PaymentNotificationRecord, PaymentNotificationRepository } from "./repository";

export const PAYMENT_RUNTIME_DISPATCH_TIMEOUT_MS = 1_500;

type RuntimeDispatchConfig = Pick<
  Env,
  "GENERATION_RUNTIME_URL" | "GENERATION_RUNTIME_SERVICE_TOKEN"
>;

type WarningReason =
  | "missing_configuration"
  | "lookup_failed"
  | "http_error"
  | "timeout"
  | "request_failed";

type DispatchSkipReason = "notification_not_found" | "notification_not_pending";

export type PaymentNotificationDispatchResult =
  | { attempted: false; reason: DispatchSkipReason | WarningReason }
  | { attempted: true; dispatched: true; httpStatus: number }
  | {
      attempted: true;
      dispatched: false;
      reason: Exclude<WarningReason, "missing_configuration" | "lookup_failed">;
      httpStatus?: number;
    };

type FetchLike = (input: Parameters<typeof fetch>[0], init?: RequestInit) => Promise<Response>;
type WarningFields = Record<string, string | number | null | undefined>;
type PaymentNotificationLookup = Pick<PaymentNotificationRepository, "findById">;

export type PaymentNotificationDispatchOptions = {
  config?: RuntimeDispatchConfig;
  repository?: PaymentNotificationLookup;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  warn?: (fields: WarningFields, message: string) => void;
};

function bounded(value: string): string {
  return value.slice(0, 128);
}

function isTimeoutError(error: unknown): boolean {
  return (
    (error instanceof DOMException || error instanceof Error) &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

function timeoutMs(options: PaymentNotificationDispatchOptions): number {
  const requested = options.timeoutMs ?? PAYMENT_RUNTIME_DISPATCH_TIMEOUT_MS;
  return Number.isFinite(requested)
    ? Math.max(1, Math.floor(requested))
    : PAYMENT_RUNTIME_DISPATCH_TIMEOUT_MS;
}

function warn(
  notificationId: string,
  reason: WarningReason,
  options: PaymentNotificationDispatchOptions,
  status?: PaymentNotificationRecord["status"],
  httpStatus?: number,
) {
  const fields: WarningFields = {
    event: "payment_runtime_dispatch_warning",
    notificationId: bounded(notificationId),
    status,
    reason,
    httpStatus,
    timeoutMs: timeoutMs(options),
  };
  const writeWarning =
    options.warn ?? ((warningFields, message) => appLogger.warn(warningFields, message));
  writeWarning(fields, "payment runtime dispatch deferred");
}

async function dispatchPaymentNotification(
  notification: PaymentNotificationRecord,
  options: PaymentNotificationDispatchOptions,
): Promise<PaymentNotificationDispatchResult> {
  const config = options.config ?? {
    GENERATION_RUNTIME_URL: env.GENERATION_RUNTIME_URL,
    GENERATION_RUNTIME_SERVICE_TOKEN: env.GENERATION_RUNTIME_SERVICE_TOKEN,
  };
  if (!config.GENERATION_RUNTIME_URL || !config.GENERATION_RUNTIME_SERVICE_TOKEN) {
    warn(notification.id, "missing_configuration", options, notification.status);
    return { attempted: false, reason: "missing_configuration" };
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const endpoint = `${config.GENERATION_RUNTIME_URL.replace(/\/+$/, "")}/internal/payment-dispatch`;

  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.GENERATION_RUNTIME_SERVICE_TOKEN}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        notificationId: notification.id,
        workflowInstanceId: notification.id,
      }),
      signal: AbortSignal.timeout(timeoutMs(options)),
    });

    if (!response.ok) {
      warn(notification.id, "http_error", options, notification.status, response.status);
      return {
        attempted: true,
        dispatched: false,
        reason: "http_error",
        httpStatus: response.status,
      };
    }

    return { attempted: true, dispatched: true, httpStatus: response.status };
  } catch (error) {
    const reason = isTimeoutError(error) ? "timeout" : "request_failed";
    warn(notification.id, reason, options, notification.status);
    return { attempted: true, dispatched: false, reason };
  }
}

export async function dispatchPendingPaymentNotification(
  notificationId: string,
  options: PaymentNotificationDispatchOptions = {},
): Promise<PaymentNotificationDispatchResult> {
  const repository = options.repository ?? new PaymentNotificationRepository();
  let notification: PaymentNotificationRecord | null;

  try {
    notification = await repository.findById(notificationId);
  } catch {
    warn(notificationId, "lookup_failed", options);
    return { attempted: false, reason: "lookup_failed" };
  }

  if (!notification) return { attempted: false, reason: "notification_not_found" };
  if (notification.status !== "pending") {
    return { attempted: false, reason: "notification_not_pending" };
  }

  return dispatchPaymentNotification(notification, options);
}
