import type {
  ApiFailure,
  ApiSuccess,
  FlowShotsRequest,
  FlowShotsResponse,
  FlowTextGenerateRequest,
  FlowTextGenerateResponse,
} from "@repo/shared";
import { ApiError, quietApi } from "@/lib/api";
import { type DesktopAiNeed, getApiKeyNeed, getDesktopAiNeed } from "@/lib/api-keys";

export interface FlowAiErrorState {
  kind: "missing-key" | "auth-failed" | "error";
  missingKey: boolean;
  authFailed: boolean;
  openSettings: boolean;
  need: DesktopAiNeed | null;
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
  const need = isApiError ? getDesktopAiNeed(error.code) : null;
  const needsChatKey = isApiError && getApiKeyNeed(error.code) === "chat";
  const isAuthFailed =
    isApiError &&
    !need &&
    !needsChatKey &&
    (error.code === "BYOK_AUTH_FAILED" || (error.status === 422 && !isInvalidUrl));
  const isMissingKey =
    !need &&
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
    need,
    message,
  };
}

async function readFlowAi<T>(response: Response): Promise<T> {
  const json = (await response.json()) as ApiSuccess<T> | ApiFailure;
  if (json.success) return json.data;
  throw new ApiError(
    json.error?.message || "Flow text generation failed",
    json.error?.code,
    json.error?.details,
    response.status,
  );
}

export async function requestFlowTextGenerate(
  input: FlowTextGenerateRequest,
): Promise<FlowTextGenerateResponse> {
  return readFlowAi(await quietApi.api.agent.flow.text.$post({ json: input }));
}

export async function requestFlowShots(input: FlowShotsRequest): Promise<FlowShotsResponse> {
  return readFlowAi(await quietApi.api.agent.flow.shots.$post({ json: input }));
}
