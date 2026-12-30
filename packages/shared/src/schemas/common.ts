import { z } from "zod";

/**
 * Unified API Response Structure
 *
 * All API endpoints return either:
 * - Success: { success: true, data: T }
 * - Error: { success: false, error: { message, code?, issues? } }
 */

export const apiErrorDetailSchema = z.object({
  message: z.string(),
  code: z.string().optional(),
  issues: z.array(z.any()).optional(),
  details: z.record(z.string(), z.unknown()).optional(),
});

export type ApiErrorDetail = z.infer<typeof apiErrorDetailSchema>;

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: ApiErrorDetail;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export const paginationSchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(10),
});

export type Pagination = z.infer<typeof paginationSchema>;

/**
 * Standard API error codes
 * Used for consistent error handling across frontend and backend
 */
export const ERROR_CODES = {
  // Authentication errors
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  SESSION_EXPIRED: "SESSION_EXPIRED",

  // Validation errors
  BAD_REQUEST: "BAD_REQUEST",
  VALIDATION_ERROR: "VALIDATION_ERROR",

  // Resource errors
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",

  // Rate limiting
  RATE_LIMITED: "RATE_LIMITED",

  // Storage quota
  INSUFFICIENT_STORAGE: "INSUFFICIENT_STORAGE",
  UPLOAD_SIZE_MISMATCH: "UPLOAD_SIZE_MISMATCH",

  // Payment errors (paywall errors - special handling in frontend)
  INSUFFICIENT_BALANCE: "INSUFFICIENT_BALANCE",
  PAYMENT_REQUIRED: "PAYMENT_REQUIRED",
  SUBSCRIPTION_REQUIRED: "SUBSCRIPTION_REQUIRED",
  LIMIT_REACHED: "LIMIT_REACHED",
  ACTIVE_GENERATION_LIMIT_REACHED: "ACTIVE_GENERATION_LIMIT_REACHED",
  GENERATION_CLEARANCE_REQUIRED: "GENERATION_CLEARANCE_REQUIRED",
  GENERATION_CONTENT_BLOCKED: "GENERATION_CONTENT_BLOCKED",
  GENERATION_OUTPUT_BLOCKED: "GENERATION_OUTPUT_BLOCKED",

  // Server errors
  INTERNAL_ERROR: "INTERNAL_ERROR",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
  TIMEOUT: "TIMEOUT",

  LLM_KEY_REQUIRED: "LLM_KEY_REQUIRED",
  AI_SOURCE_REQUIRED: "AI_SOURCE_REQUIRED",
  CLOUD_SIGN_IN_REQUIRED: "CLOUD_SIGN_IN_REQUIRED",
  CLOUD_BALANCE_EMPTY: "CLOUD_BALANCE_EMPTY",
  CLOUD_UNREACHABLE: "CLOUD_UNREACHABLE",
  CLOUD_UPLOAD_FAILED: "CLOUD_UPLOAD_FAILED",
  CLOUD_FEATURE_UNAVAILABLE: "CLOUD_FEATURE_UNAVAILABLE",
  MEDIA_KEY_REQUIRED: "MEDIA_KEY_REQUIRED",
  LLM_KEY_REJECTED: "LLM_KEY_REJECTED",
  LLM_BALANCE_EMPTY: "LLM_BALANCE_EMPTY",
  MEDIA_KEY_REJECTED: "MEDIA_KEY_REJECTED",
  MEDIA_BALANCE_EMPTY: "MEDIA_BALANCE_EMPTY",

  // Provider errors
  PROVIDER_CONTENT_POLICY: "PROVIDER_CONTENT_POLICY",
  PROVIDER_INVALID_REQUEST: "PROVIDER_INVALID_REQUEST",
  PROVIDER_EXECUTION_FAILED: "PROVIDER_EXECUTION_FAILED",
  PROVIDER_MAX_RETRIES_EXCEEDED: "PROVIDER_MAX_RETRIES_EXCEEDED",
  PROVIDER_RETRYABLE: "PROVIDER_RETRYABLE",

  // Layer decomposition errors
  DECOMPOSE_NO_SUBJECT: "DECOMPOSE_NO_SUBJECT",
  DECOMPOSE_INPAINT_FAILED: "DECOMPOSE_INPAINT_FAILED",
  DECOMPOSE_FAILED: "DECOMPOSE_FAILED",
  INVALID_IMAGE_URL: "INVALID_IMAGE_URL",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/**
 * Error codes that should trigger paywall modal instead of toast
 * These errors indicate the user needs to add balance
 */
export const PAYWALL_ERROR_CODES: ErrorCode[] = [
  ERROR_CODES.INSUFFICIENT_BALANCE,
  ERROR_CODES.PAYMENT_REQUIRED,
  ERROR_CODES.SUBSCRIPTION_REQUIRED,
  ERROR_CODES.LIMIT_REACHED,
];

/**
 * Check if an error code is a paywall error
 * Paywall errors are handled differently - they show a modal instead of a toast
 */
export function isPaywallError(code: string | undefined): boolean {
  if (!code) return false;
  return PAYWALL_ERROR_CODES.includes(code as ErrorCode);
}
