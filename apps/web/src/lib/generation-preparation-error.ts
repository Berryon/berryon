import { i18n } from "@/i18n";
import { isBillingEnabled } from "@/lib/billing-mode";
import { canvasErrors as enCanvasErrors } from "@/locales/en/canvas-errors";
import { nodeFlow as enNodeFlow } from "@/locales/en/node-flow";

type GenerationErrorKey = keyof typeof enCanvasErrors.generation;
export type NodeFlowErrorSubKey = keyof typeof enNodeFlow.errors;

const DOMAIN_ERROR_KEY_BY_CODE: Readonly<Record<string, GenerationErrorKey>> = {
  price_changed: "priceChanged",
  ai_source_required: "source",
  cloud_balance_empty: "cloudBalance",
  cloud_sign_in_required: "cloudSignIn",
  cloud_unreachable: "cloudUnreachable",
  cloud_upload_failed: "cloudUpload",
  cloud_feature_unavailable: "cloudFeature",
  generation_input_preparation_failed: "generation_input_preparation_failed",
  generation_attempt_preparation_failed: "generation_attempt_preparation_failed",
  generation_lane_admission_failed: "generation_lane_admission_failed",
  generation_start_failed: "generation_start_failed",
  provider_content_policy: "contentPolicy",
  content_policy_violation: "contentPolicy",
  generation_output_blocked: "outputPolicy",
  generation_content_blocked: "contentBlocked",
  generation_delivery_timeout: "deliveryTimeout",
  generation_result_unknown: "resultUnknown",
  generation_storage_failed: "storageFailed",
  byok_credentials_unavailable: "keyUnavailable",
  media_key_rejected: "keyRejected",
  media_balance_empty: "providerBalance",
  timeout: "timeout",
  provider_timeout: "timeout",
  provider_cancelled: "cancelled",
  task_cancelled: "cancelled",
  decompose_no_subject: "decomposeNoSubject",
  decompose_inpaint_failed: "decomposeFailed",
  decompose_failed: "decomposeFailed",
  invalid_image_url: "invalidImageUrl",
  provider_invalid_request: "invalidRequest",
  active_generation_limit_reached: "activeLimit",
  insufficient_credits: "insufficientBalance",
  insufficient_balance: "insufficientBalance",
  rate_limited: "rateLimited",
  service_unavailable: "serviceUnavailable",
  model_retired: "modelRetired",
  model_provider_unavailable: "serviceUnavailable",
  generation_output_moderation_unavailable: "serviceUnavailable",
  output_moderation_unavailable: "serviceUnavailable",
};

const NODE_FLOW_ERROR_SUBKEY_BY_CODE: Readonly<Record<string, NodeFlowErrorSubKey>> = {
  price_changed: "priceChanged",
  ai_source_required: "source",
  cloud_balance_empty: "cloudBalance",
  cloud_sign_in_required: "cloudSignIn",
  cloud_unreachable: "cloudUnreachable",
  cloud_upload_failed: "cloudUpload",
  cloud_feature_unavailable: "cloudFeature",
  provider_content_policy: "contentPolicy",
  content_policy_violation: "contentPolicy",
  generation_output_blocked: "outputPolicy",
  generation_content_blocked: "contentBlocked",
  generation_delivery_timeout: "deliveryTimeout",
  generation_result_unknown: "resultUnknown",
  generation_storage_failed: "storageFailed",
  byok_credentials_unavailable: "keyUnavailable",
  timeout: "timeout",
  provider_timeout: "timeout",
  provider_cancelled: "cancelled",
  task_cancelled: "cancelled",
  rate_limited: "rateLimited",
  service_unavailable: "serviceUnavailable",
  model_retired: "modelRetired",
  model_provider_unavailable: "serviceUnavailable",
  generation_output_moderation_unavailable: "serviceUnavailable",
  output_moderation_unavailable: "serviceUnavailable",
  provider_invalid_request: "invalidRequest",
  generation_lane_admission_failed: "serviceUnavailable",
  insufficient_credits: "insufficientBalance",
  insufficient_balance: "insufficientBalance",
  active_generation_limit_reached: "activeLimit",
  llm_key_required: "keyRequired",
  media_key_required: "keyRequired",
  media_key_rejected: "keyRejected",
  media_balance_empty: "providerBalance",
};

function normalizeErrorCode(errorCode: string | null | undefined): string | undefined {
  const normalized = errorCode?.trim().toLowerCase();
  return normalized || undefined;
}

function displayErrorCode(errorCode: string | null | undefined): string | undefined {
  const code = normalizeErrorCode(errorCode);
  return !isBillingEnabled() && code === "generation_delivery_timeout"
    ? "generation_result_unknown"
    : code;
}

export interface GenerationErrorCopyOverrides {
  contentPolicy?: string;
  outputPolicy?: string;
  deliveryTimeout?: string;
  cancelled?: string;
  fallback?: string;
  translate?: (canvasSubKey: string, defaultValue: string) => string;
}

export function getGenerationPreparationErrorMessage(code: string | null) {
  switch (normalizeErrorCode(code)) {
    case "generation_input_preparation_failed":
    case "generation_attempt_preparation_failed":
    case "generation_lane_admission_failed":
    case "generation_start_failed": {
      const normalizedCode = normalizeErrorCode(code)! as
        | "generation_input_preparation_failed"
        | "generation_attempt_preparation_failed"
        | "generation_lane_admission_failed"
        | "generation_start_failed";
      return i18n.t(`canvas:errors.generation.${normalizedCode}`, {
        defaultValue: enCanvasErrors.generation[normalizedCode],
      });
    }
    default:
      return undefined;
  }
}

function getOverrideForKey(
  key: GenerationErrorKey,
  overrides?: GenerationErrorCopyOverrides,
): string | undefined {
  if (!overrides) return undefined;
  switch (key) {
    case "contentPolicy":
      return overrides.contentPolicy;
    case "outputPolicy":
      return overrides.outputPolicy;
    case "deliveryTimeout":
      return overrides.deliveryTimeout;
    case "cancelled":
      return overrides.cancelled;
    default:
      return undefined;
  }
}

/**
 * Closed C-end UI error resolver mapping domain errorCode values to localized copy.
 * Never reads or returns raw upstream error messages.
 */
export function resolveGenerationErrorMessage(
  errorCode: string | null | undefined,
  overrides?: GenerationErrorCopyOverrides,
): string | undefined {
  const normalizedCode = displayErrorCode(errorCode);
  const key = normalizedCode ? DOMAIN_ERROR_KEY_BY_CODE[normalizedCode] : undefined;
  if (!key) {
    return overrides?.fallback;
  }
  const override = getOverrideForKey(key, overrides);
  if (override) {
    return override;
  }
  const defaultValue = enCanvasErrors.generation[key];
  if (overrides?.translate) {
    return overrides.translate(`errors.generation.${key}`, defaultValue);
  }
  return i18n.t(`canvas:errors.generation.${key}`, { defaultValue });
}

export function getNodeFlowErrorSubKey(errorCode: string | null | undefined): NodeFlowErrorSubKey {
  const normalizedCode = displayErrorCode(errorCode);
  return (normalizedCode ? NODE_FLOW_ERROR_SUBKEY_BY_CODE[normalizedCode] : undefined) ?? "failed";
}

export function getNodeFlowErrorKey(
  errorCode: string | null | undefined,
): `errors.${NodeFlowErrorSubKey}` {
  return `errors.${getNodeFlowErrorSubKey(errorCode)}`;
}

export function resolveNodeFlowErrorMessage(errorCode: string | null | undefined): string {
  const subKey = getNodeFlowErrorSubKey(errorCode);
  return i18n.t(`nodeFlow:errors.${subKey}`, {
    defaultValue: enNodeFlow.errors[subKey],
  });
}
