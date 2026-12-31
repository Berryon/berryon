import { hcWithType } from "@repo/api/client";
import { type ApiFailure, type ApiSuccess, isPaywallError } from "@repo/shared";
import { toast } from "sonner";
import { env } from "../env";
import { i18n } from "../i18n";
import { openGenerationTasksPanel } from "../stores/use-canvas-rail-store";
import { openRechargeDialog } from "../stores/use-recharge-store";
import {
  isActiveGenerationLimitError,
  parseActiveGenerationLimitDetails,
} from "./active-generation-limit";
import { getApiKeyCopy, getApiKeyNeed, showApiKeyToast } from "./api-keys";
import { refreshWebPricingTariffs } from "./pricing-tariffs-client";
import { trackPaywallShown } from "./product-analytics";
import { fetchWithRequestIntegrity } from "./request-integrity";

/**
 * Custom API error with error code support
 * Allows frontend to handle different error types appropriately
 */
export class ApiError extends Error {
  code?: string;
  details?: Record<string, unknown>;
  status?: number;

  constructor(message: string, code?: string, details?: Record<string, unknown>, status?: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

/**
 * Turns HTTP errors into coded ApiErrors and shows a toast for non-paywall errors.
 */
async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  quiet = false,
): Promise<Response> {
  const response = await fetchWithRequestIntegrity(input, {
    ...init,
    credentials: "include", // Important: allows cookies for Better Auth
  });

  if (!response.ok) {
    // Clone response to preserve the body for hono client to read
    const clonedResponse = response.clone();
    let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
    let errorCode: string | undefined;
    let errorDetails: Record<string, unknown> | undefined;

    try {
      const errorData = (await clonedResponse.json()) as ApiFailure;
      errorMessage = errorData.error?.message || errorMessage;
      errorCode = errorData.error?.code;
      errorDetails = errorData.error?.details;
    } catch {
      // If parsing fails, use default message
    }

    // Balance paywall errors open the top-up dialog.
    // 401/UNAUTHORIZED is silently thrown — route guards (AppLayout/CanvasLayout)
    // detect the missing session and redirect to /login, so a toast would be redundant.
    // Other errors show a toast.
    if (errorCode === "PRICE_CHANGED") {
      errorCode = "QUOTE_CHANGED";
      errorMessage = i18n.t("common:errors.priceChanged");
    }
    if (errorCode === "QUOTE_CHANGED") {
      void refreshWebPricingTariffs({ force: true });
    }
    if (errorCode === "MODEL_RETIRED") errorMessage = i18n.t("common:errors.modelRetired");
    if (errorCode === "GENERATION_CONTENT_BLOCKED") {
      errorMessage = i18n.t("common:errors.generationNotAllowed");
    }
    if (errorCode === "UPLOAD_RELAY_UNAVAILABLE")
      errorMessage = i18n.t("canvas:errors.uploadFailed");
    const keyNeed = getApiKeyNeed(errorCode);
    if (keyNeed) errorMessage = getApiKeyCopy(keyNeed, errorDetails).message;
    if (quiet) {
      throw new ApiError(errorMessage, errorCode, errorDetails, response.status);
    }
    if (keyNeed) {
      showApiKeyToast(keyNeed, errorDetails);
    } else if (isActiveGenerationLimitError(errorCode)) {
      await i18n.loadNamespaces("canvas");
      const details = parseActiveGenerationLimitDetails(errorDetails);
      const hasCounts = details.limit !== null && details.activeCount !== null;
      const title = i18n.t("canvas:chat.generationLimit.title");
      const description = i18n.t(
        hasCounts
          ? "canvas:chat.generationLimit.description"
          : "canvas:chat.generationLimit.fallback",
        hasCounts ? { limit: details.limit, activeCount: details.activeCount } : undefined,
      );
      errorMessage = `${title}. ${description}`;
      toast.warning(title, {
        description,
        action: {
          label: i18n.t("canvas:chat.generationLimit.viewTasks"),
          onClick: openGenerationTasksPanel,
        },
      });
    } else if (isPaywallError(errorCode)) {
      trackPaywallShown("insufficient_balance", { error_code: errorCode });
      openRechargeDialog("insufficient_balance");
    } else if (
      response.status !== 401 &&
      errorCode !== "UNAUTHORIZED" &&
      errorCode !== "BRAND_MANUAL_UPLOAD_MISSING" &&
      errorCode !== "EMAIL_DOMAIN_NOT_ALLOWED" &&
      errorCode !== "GENERATION_CLEARANCE_REQUIRED" &&
      !(errorCode === "QUOTE_CHANGED" && typeof errorDetails?.microUsd === "number") &&
      errorCode !== "CANVAS_DELTA_REVISION_MISMATCH" &&
      errorCode !== "CANVAS_DELTA_SCHEMA_MISMATCH" &&
      errorCode !== "CANVAS_REVISION_CONFLICT"
    ) {
      toast.error(errorMessage);
    }

    throw new ApiError(errorMessage, errorCode, errorDetails, response.status);
  }

  return response;
}

/**
 * Pre-compiled Hono RPC client with custom fetch wrapper
 * Uses hcWithType for better IDE performance - types are pre-computed at build time
 */
export const api = hcWithType(env.VITE_API_URL, {
  fetch: apiFetch,
});

/**
 * Helper type to extract the data type from an ApiSuccess response.
 * Since our API always returns { success: true, data: T } for success responses,
 * this extracts T from ApiSuccess<T>.
 */
export type ExtractData<T> =
  Extract<T, ApiSuccess<unknown>> extends ApiSuccess<infer D> ? D : never;

type JsonResponse = {
  json: () => Promise<unknown>;
};

type JsonBody<TResponse extends JsonResponse> = Awaited<ReturnType<TResponse["json"]>>;

/**
 * Helper function to unwrap API response and extract data.
 * Since apiFetch throws on errors, we can safely assume success responses.
 * This provides runtime unwrapping with type inference.
 */
export async function unwrap<TResponse extends JsonResponse>(
  responsePromise: Promise<TResponse>,
): Promise<ExtractData<JsonBody<TResponse>>> {
  const response = await responsePromise;
  const json = (await response.json()) as ApiSuccess<ExtractData<JsonBody<TResponse>>> | ApiFailure;
  if (!json.success) {
    throw new Error(json.error?.message || "Unknown error");
  }
  return json.data;
}

/** Polling surfaces own their connection and mutation error UI. */
export const quietApi = hcWithType(env.VITE_API_URL, {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => apiFetch(input, init, true),
});
