import { ERROR_CODES, getApimartFailureErrorCode, getApimartFailureReason } from "@repo/shared";
import { ApimartApiError } from "./apimart-provider-http";
import { getProviderAccountError } from "./provider-account-error";
import { isSelfHostMode } from "./self-host-mode";

export interface ProviderTaskFailure {
  errorCode: string;
  errorMessage: string;
}

interface ProviderTaskFailureOptions {
  retryable: boolean;
  recovery?: boolean;
}

type FalValidationDetail = {
  type?: unknown;
  msg?: unknown;
  url?: unknown;
};

const CONTENT_POLICY_MESSAGE_KEY = "errors.provider.contentPolicy";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getFalValidationDetails(error: unknown): FalValidationDetail[] {
  if (!isRecord(error)) {
    return [];
  }

  const body = error.body;
  if (!isRecord(body)) {
    return [];
  }

  const detail = body.detail;
  if (Array.isArray(detail)) {
    return detail.filter(isRecord);
  }

  if (typeof detail === "string") {
    return [{ msg: detail }];
  }

  return [];
}

function isContentPolicyDetail(detail: FalValidationDetail): boolean {
  if (detail.type === "content_policy_violation") {
    return true;
  }

  if (typeof detail.url === "string" && detail.url.includes("content_policy_violation")) {
    return true;
  }

  if (typeof detail.msg === "string") {
    const message = detail.msg.toLowerCase();
    return message.includes("content checker") || message.includes("content policy");
  }

  return false;
}

export function isProviderContentPolicyError(error: unknown): boolean {
  return getFalValidationDetails(error).some(isContentPolicyDetail);
}

/**
 * Server-side failure record. `errorMessage` is a diagnostic for operators and may quote the
 * provider; user-facing responses never include it and render `errorCode` instead.
 */
export function getProviderTaskFailure(
  error: unknown,
  options: ProviderTaskFailureOptions,
): ProviderTaskFailure {
  if (
    options.recovery &&
    isRecord(error) &&
    [error.status, error.code].some((status) => status === 404 || status === 410)
  )
    return {
      errorCode: "PROVIDER_REQUEST_EXPIRED",
      errorMessage: "The provider no longer has this request or result.",
    };
  if (isApimartTimeoutError(error)) {
    return {
      errorCode: ERROR_CODES.TIMEOUT,
      errorMessage: error.message,
    };
  }

  if (isProviderContentPolicyError(error)) {
    return {
      errorCode: ERROR_CODES.PROVIDER_CONTENT_POLICY,
      errorMessage: CONTENT_POLICY_MESSAGE_KEY,
    };
  }

  if (error instanceof ApimartApiError && error.taskError !== undefined) {
    const reason = getApimartFailureReason(error.taskError);
    const errorCode = getApimartFailureErrorCode(error.taskError);
    if (errorCode) {
      return { errorCode, errorMessage: `APIMart task failed (${reason}): ${error.message}` };
    }
  }

  const errorMessage = error instanceof Error ? error.message : "Provider execution failed";
  const account = isSelfHostMode() && !options.recovery ? getProviderAccountError(error) : null;
  if (account)
    return {
      errorCode:
        account === "key" ? ERROR_CODES.MEDIA_KEY_REJECTED : ERROR_CODES.MEDIA_BALANCE_EMPTY,
      errorMessage,
    };
  const errorCode = options.retryable
    ? ERROR_CODES.PROVIDER_MAX_RETRIES_EXCEEDED
    : ERROR_CODES.PROVIDER_EXECUTION_FAILED;

  return { errorCode, errorMessage };
}

function isApimartTimeoutError(error: unknown): error is Error {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "ApimartTimeoutError"
  );
}
