import { ERROR_CODES, type ErrorCode } from "../schemas/common";

/**
 * For APIMart data.status=failed, the documented data.error.reason determines the Berryon code.
 * Both error.code and error.type are task_failed. error.message varies by language and over time,
 * so exclude it from classification and user-facing output.
 */
const APIMART_REASON_ERROR_CODES: Readonly<Record<string, ErrorCode>> = {
  content_policy_violation: ERROR_CODES.PROVIDER_CONTENT_POLICY,
  invalid_parameter: ERROR_CODES.PROVIDER_INVALID_REQUEST,
  unsupported_option: ERROR_CODES.PROVIDER_INVALID_REQUEST,
  invalid_media: ERROR_CODES.INVALID_IMAGE_URL,
  media_unreachable: ERROR_CODES.INVALID_IMAGE_URL,
  generation_timeout: ERROR_CODES.TIMEOUT,
  service_unavailable: ERROR_CODES.SERVICE_UNAVAILABLE,
  delivery_failed: ERROR_CODES.PROVIDER_EXECUTION_FAILED,
  internal_error: ERROR_CODES.PROVIDER_EXECUTION_FAILED,
  unknown_error: ERROR_CODES.PROVIDER_EXECUTION_FAILED,
};

/** Read the machine-readable `reason` from an APIMart task `error` object. */
export function getApimartFailureReason(error: unknown): string | null {
  if (!error || typeof error !== "object" || Array.isArray(error)) return null;
  const reason = (error as { reason?: unknown }).reason;
  if (typeof reason !== "string") return null;
  const normalized = reason.trim().toLowerCase();
  return normalized || null;
}

/**
 * Map an APIMart task `error` object to a Berryon error code. Returns `null` when the reason is
 * missing or not documented, so the caller applies its generic failure code.
 */
export function getApimartFailureErrorCode(error: unknown): ErrorCode | null {
  const reason = getApimartFailureReason(error);
  // Own keys only: a reason such as "constructor" must not resolve through Object.prototype.
  return reason && Object.hasOwn(APIMART_REASON_ERROR_CODES, reason)
    ? APIMART_REASON_ERROR_CODES[reason]
    : null;
}

export function isApimartContentPolicyError(error: unknown): boolean {
  return getApimartFailureErrorCode(error) === ERROR_CODES.PROVIDER_CONTENT_POLICY;
}
