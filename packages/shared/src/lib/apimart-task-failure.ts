import { ERROR_CODES, type ErrorCode } from "../schemas/common";

/**
 * APIMart task failure reasons, mapped to Berryon error codes.
 *
 * Source: APIMart docs, "Task failure reasons": when `data.status` is `failed`, read
 * `data.error.reason` to choose an action. `error.code` and `error.type` are both `task_failed`
 * and do not identify the cause. `error.message` is localized by the `language` query parameter
 * and its wording changes over time, so it is never used for classification and never shown to
 * users.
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
