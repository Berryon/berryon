import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { wrapLanguageModel } from "ai";
import { appLogger } from "../logger";
import {
  type AgentImageResolver,
  buildRemoteImageRetryBody,
  inlineImageErrorMiddleware,
  redactInlineImageError,
} from "./remote-image-retry";
import type { AgentModelIdentity } from "./types";

export const AGENT_V2_MODELS = ["minimax-m3", "deepseek-v4-flash-vision"] as const;
export type AgentV2Model = (typeof AGENT_V2_MODELS)[number];
export const DEFAULT_AGENT_V2_MODEL: AgentV2Model = "deepseek-v4-flash-vision";
const DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com";
const modelLogger = appLogger.child({ component: "agent-model" });

type AnthropicLanguageModel = ReturnType<ReturnType<typeof createAnthropic>["messages"]>;
type OpenAIChatLanguageModel = ReturnType<ReturnType<typeof createOpenAI>["chat"]>;
type OpenAIResponsesLanguageModel = ReturnType<ReturnType<typeof createOpenAI>["responses"]>;
export type MastraAgentLanguageModel =
  | AnthropicLanguageModel
  | OpenAIChatLanguageModel
  | OpenAIResponsesLanguageModel;

export interface MastraModelEnv {
  AGENT_V2_DEEPSEEK_PROTOCOL?: "openai-chat-completions" | "openai-responses";
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_BASE_URL?: string;
  ANTHROPIC_MODEL: string;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_BASE_URL?: string;
  DEEPSEEK_MODEL: string;
}

export interface MastraModelConfig {
  identity: AgentModelIdentity;
  model: MastraAgentLanguageModel;
}

interface MastraModelOptions {
  fetchModel?: typeof fetch;
  resolveImageDataUrl?: AgentImageResolver;
  requestId?: string;
}

export function getDeepSeekOptions(
  requiredToolName?: string,
  protocol: AgentModelIdentity["protocol"] = "openai-responses",
) {
  const reasoningEffort = requiredToolName ? "none" : "low";
  return {
    openai: {
      reasoningEffort,
      ...(protocol === "openai-responses" ? { forceReasoning: true, store: false } : {}),
    },
  };
}

export function deepSeekStep(identity: AgentModelIdentity, requiredToolName?: string) {
  return identity.provider === "deepseek"
    ? { providerOptions: getDeepSeekOptions(requiredToolName, identity.protocol) }
    : {};
}

export function resolveAgentRuntimeSelection(input: {
  agentEngine?: "legacy" | "mastra";
  agentV2Model?: AgentV2Model;
}): { engine: "legacy"; model: null } | { engine: "mastra"; model: AgentV2Model } {
  const engine = input.agentEngine ?? "mastra";
  if (engine === "legacy") return { engine, model: null };
  return { engine, model: input.agentV2Model ?? DEFAULT_AGENT_V2_MODEL };
}

export function createMastraModel(
  modelChoice: AgentV2Model,
  env: MastraModelEnv,
  options: MastraModelOptions = {},
): MastraModelConfig {
  if (modelChoice === "minimax-m3") return createMiniMaxModel(env, options);
  return createDeepSeekModel(env, options);
}

function createMiniMaxModel(env: MastraModelEnv, options: MastraModelOptions): MastraModelConfig {
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("[Agent V2] MiniMax Anthropic-compatible endpoint is not configured");
  }
  const rawBaseUrl = env.ANTHROPIC_BASE_URL?.trim() || "https://api.anthropic.com";
  const isOfficialAnthropic = rawBaseUrl.includes("api.anthropic.com");
  const modelName =
    env.ANTHROPIC_MODEL?.trim() || (isOfficialAnthropic ? "claude-sonnet-4-6" : "MiniMax-M3");
  const providerName = isOfficialAnthropic ? "anthropic" : "minimax";
  const provider = createAnthropic({
    apiKey,
    authToken: undefined,
    baseURL: toVersionedAnthropicBaseURL(rawBaseUrl),
    name: providerName,
    fetch: options.fetchModel,
  });
  return {
    identity: {
      provider: providerName,
      protocol: "anthropic-messages",
      model: modelName,
    },
    model: provider.messages(modelName),
  };
}

function createDeepSeekModel(env: MastraModelEnv, options: MastraModelOptions): MastraModelConfig {
  if (!env.DEEPSEEK_API_KEY?.trim()) {
    throw new Error("[Agent V2] DeepSeek requires a non-blank DEEPSEEK_API_KEY");
  }
  const protocol =
    env.AGENT_V2_DEEPSEEK_PROTOCOL === "openai-chat-completions"
      ? ("openai-chat-completions" as const)
      : ("openai-responses" as const);
  const provider = createOpenAI({
    apiKey: env.DEEPSEEK_API_KEY,
    baseURL: normalizeDeepSeekBaseURL(env.DEEPSEEK_BASE_URL, protocol),
    fetch: (input, init) => deepSeekFetch(input, init, options),
    name: "deepseek",
  });
  const model =
    protocol === "openai-responses"
      ? provider.responses(env.DEEPSEEK_MODEL)
      : provider.chat(env.DEEPSEEK_MODEL);
  return {
    identity: {
      provider: "deepseek",
      protocol,
      model: env.DEEPSEEK_MODEL,
    },
    model: options.resolveImageDataUrl
      ? wrapLanguageModel({ model, middleware: inlineImageErrorMiddleware })
      : model,
  };
}

function normalizeDeepSeekBaseURL(
  configuredBaseURL: string | undefined,
  protocol: AgentModelIdentity["protocol"],
) {
  const baseURL = (configuredBaseURL ?? DEFAULT_DEEPSEEK_BASE_URL).replace(/\/+$/, "");
  if (protocol === "openai-responses" && baseURL === `${DEFAULT_DEEPSEEK_BASE_URL}/v1`) {
    return DEFAULT_DEEPSEEK_BASE_URL;
  }
  return baseURL;
}

async function deepSeekFetch(
  input: Parameters<typeof fetch>[0],
  init: Parameters<typeof fetch>[1],
  { resolveImageDataUrl, requestId, fetchModel: transport = fetch }: MastraModelOptions,
) {
  const fetchModel = async (
    request: Parameters<typeof fetch>[1],
    stage: "initial_request" | "inline_retry" | "url_retry",
  ) => {
    const startedAt = performance.now();
    try {
      const response = await transport(input, request);
      const traceId = response.headers.get("x-ds-trace-id");
      modelLogger[response.ok ? "info" : "warn"](
        {
          requestId,
          stage,
          durationMs: Math.round(performance.now() - startedAt),
          statusCode: response.status,
          ...(traceId && /^[\w.-]{1,128}$/.test(traceId) ? { providerTraceId: traceId } : {}),
        },
        "Agent model response headers received",
      );
      return response;
    } catch (error) {
      modelLogger.warn(
        {
          requestId,
          stage,
          durationMs: Math.round(performance.now() - startedAt),
          reason: request?.signal?.aborted ? "aborted" : "network_error",
        },
        "Agent model request failed",
      );
      throw error;
    }
  };
  let request = init;
  if (typeof init?.body === "string") {
    const body = JSON.parse(init.body) as Record<string, unknown>;
    if (body.reasoning_effort === "none") {
      body.reasoning_effort = undefined;
      body.thinking = { type: "disabled" };
      request = { ...init, body: JSON.stringify(body) };
    }
  }
  const response = await fetchModel(request, "initial_request");
  if (response.status !== 400) return response;
  const failureBody = await response.clone().text();
  if (!/Failed to download image from https:\/\//i.test(failureBody)) return response;
  if (!resolveImageDataUrl) return fetchModel(request, "url_retry");
  if (typeof request?.body !== "string") return response;
  const recoveryStartedAt = performance.now();
  let retryBody: string | undefined;
  try {
    retryBody = await buildRemoteImageRetryBody(
      request.body,
      failureBody,
      resolveImageDataUrl,
      request.signal ?? undefined,
    );
  } catch (error) {
    let reason = "image_resolution_failed";
    if (error instanceof Error && error.message === "Agent inline image request exceeds 48 MiB") {
      reason = "request_size_limit";
    }
    if (request.signal?.aborted) reason = "aborted";
    modelLogger.warn(
      {
        requestId,
        stage: "image_recovery",
        durationMs: Math.round(performance.now() - recoveryStartedAt),
        reason,
      },
      "Agent remote image recovery failed",
    );
    request.signal?.throwIfAborted();
    return response;
  }
  if (!retryBody) {
    modelLogger.warn(
      { requestId, stage: "image_recovery", reason: "image_not_matched" },
      "Agent remote image recovery skipped",
    );
    return response;
  }
  return redactInlineImageError(await fetchModel({ ...request, body: retryBody }, "inline_retry"));
}

function toVersionedAnthropicBaseURL(baseURL: string): string {
  const normalized = baseURL.replace(/\/+$/, "");
  return normalized.endsWith("/v1") ? normalized : `${normalized}/v1`;
}
