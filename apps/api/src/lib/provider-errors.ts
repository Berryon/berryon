import { ERROR_CODES, isApimartContentPolicyError } from "@repo/shared";
import { ApimartApiError } from "./apimart-provider-http";

export interface ProviderTaskFailure {
  errorCode: string;
  errorMessage: string;
}

interface ProviderTaskFailureOptions {
  retryable: boolean;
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

function isApimartContentPolicyApiError(error: ApimartApiError): boolean {
  if (
    isApimartContentPolicyError({
      code: error.code,
      type: error.type,
      message: error.message,
    })
  ) {
    return true;
  }

  const body = (error as ApimartApiError & { body?: unknown }).body;
  if (isApimartContentPolicyError(body)) {
    return true;
  }
  return isRecord(body) && isApimartContentPolicyError(body.error);
}

export function getProviderTaskFailure(
  error: unknown,
  options: ProviderTaskFailureOptions,
): ProviderTaskFailure {
  if (isApimartTimeoutError(error)) {
    return {
      errorCode: ERROR_CODES.TIMEOUT,
      errorMessage: error.message,
    };
  }

  if (
    isProviderContentPolicyError(error) ||
    (error instanceof ApimartApiError && isApimartContentPolicyApiError(error))
  ) {
    return {
      errorCode: ERROR_CODES.PROVIDER_CONTENT_POLICY,
      errorMessage: CONTENT_POLICY_MESSAGE_KEY,
    };
  }

  const errorMessage = error instanceof Error ? error.message : "Provider execution failed";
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
