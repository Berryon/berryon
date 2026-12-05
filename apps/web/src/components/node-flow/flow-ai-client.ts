import type {
  ApiFailure,
  ApiSuccess,
  FlowAgentPlanRequest,
  FlowAgentPlanResponse,
  FlowTextGenerateRequest,
  FlowTextGenerateResponse,
} from "@repo/shared";
import { ApiError, quietApi } from "@/lib/api";

export interface FlowAiErrorState {
  missingKey: boolean;
  message: string;
}

/**
 * Identifies 503 / missing-BYOK-key responses from the Flow AI endpoints so panels can show
 * a direct Settings -> BYOK API Keys callout instead of a generic error.
 */
export function classifyFlowAiError(error: unknown, fallbackMessage: string): FlowAiErrorState {
  const message = error instanceof Error && error.message ? error.message : fallbackMessage;
  const is503 = error instanceof ApiError && error.status === 503;
  const mentionsKey = message.includes("No LLM provider key is configured");
  return {
    missingKey: is503 || mentionsKey,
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

export async function requestFlowAgentPlan(
  input: FlowAgentPlanRequest,
): Promise<FlowAgentPlanResponse> {
  const response = await quietApi.api.agent.flow.plan.$post({ json: input });
  const json = (await response.json()) as ApiSuccess<FlowAgentPlanResponse> | ApiFailure;
  if (!json.success) {
    throw new ApiError(
      json.error?.message || "Flow agent planning failed",
      json.error?.code,
      json.error?.details,
      response.status,
    );
  }
  return json.data;
}
