import type {
  ApiFailure,
  ApiSuccess,
  FlowTextGenerateRequest,
  FlowTextGenerateResponse,
} from "@repo/shared";
import { ApiError, quietApi } from "@/lib/api";
import { getApiKeyNeed } from "@/lib/api-keys";

export interface FlowAiErrorState {
  kind: "missing-key" | "auth-failed" | "error";
  missingKey: boolean;
  authFailed: boolean;
  openSettings: boolean;
  message: string;
}

/**
 * Classifies 503 missing-key vs 422/503 BYOK auth failures from the Flow AI endpoints so
 * panels can render targeted Settings -> BYOK API Keys callouts.
 */
export function classifyFlowAiError(error: unknown, fallbackMessage: string): FlowAiErrorState {
  const message = error instanceof Error && error.message ? error.message : fallbackMessage;
  const isApiError = error instanceof ApiError;
  const isInvalidUrl = isApiError && error.code === "INVALID_BASE_URL";
  const needsChatKey = isApiError && getApiKeyNeed(error.code) === "chat";
  const isAuthFailed =
    isApiError &&
    !needsChatKey &&
    (error.code === "BYOK_AUTH_FAILED" || (error.status === 422 && !isInvalidUrl));
  const isMissingKey =
    !isAuthFailed &&
    !isInvalidUrl &&
    (needsChatKey ||
      (isApiError && error.status === 503) ||
      message.includes("No LLM provider key is configured"));

  let kind: FlowAiErrorState["kind"] = "error";
  if (isAuthFailed) kind = "auth-failed";
  else if (isMissingKey) kind = "missing-key";

  return {
    kind,
    missingKey: isMissingKey,
    authFailed: isAuthFailed,
    openSettings: isMissingKey || isAuthFailed || isInvalidUrl,
    message,
  };
}

export async function requestFlowTextGenerate(
  input: FlowTextGenerateRequest,
): Promise<FlowTextGenerateResponse> {
  const response = await quietApi.api.agent.flow.text.$post({ json: input });
  const json = (await response.json()) as ApiSuccess<FlowTextGenerateResponse> | ApiFailure;
  if (!json.success) {
    throw new ApiError(
      json.error?.message || "Flow text generation failed",
      json.error?.code,
      json.error?.details,
      response.status,
    );
  }
  return json.data;
}
