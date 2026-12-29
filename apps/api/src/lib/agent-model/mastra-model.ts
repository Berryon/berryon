import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { wrapLanguageModel } from "ai";
import { desktopClient } from "../desktop-cloud-client";
import { isDesktopCloud } from "../desktop-cloud-session";
import { appLogger } from "../logger";
import { isSelfHostMode } from "../self-host-mode";
import {
  LLM_NOT_CONFIGURED_MESSAGE,
  type LlmByokCredentials,
  LlmNotConfiguredError,
  type LlmProviderChoice,
  resolveLlmProvider,
} from "./llm-provider";
import { withLocalImages } from "./local-image-inline";
import {
  type AgentImageResolver,
  buildRemoteImageRetryBody,
  inlineImageErrorMiddleware,
  redactInlineImageError,
} from "./remote-image-retry";
import type { AgentModelIdentity } from "./types";
import { withCacheHitUsage } from "./usage";

const AGENT_V2_MODELS = ["deepseek-v4-flash-vision"] as const;
export type AgentV2Model = (typeof AGENT_V2_MODELS)[number];
export const DEFAULT_AGENT_V2_MODEL: AgentV2Model = "deepseek-v4-flash-vision";

/** Maps a persisted or client-supplied choice that is no longer offered to the default. */
export function normalizeAgentV2Model(value: unknown): AgentV2Model {
  return AGENT_V2_MODELS.find((model) => model === value) ?? DEFAULT_AGENT_V2_MODEL;
}
const DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com";
const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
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
  OPENAI_API_KEY?: string;
  OPENAI_BASE_URL?: string;
  OPENAI_MODEL?: string;
}

export interface MastraModelConfig {
  identity: AgentModelIdentity;
  model: MastraAgentLanguageModel;
}

interface MastraModelOptions {
  /** Per-user self-host keys; they take precedence over the server env keys. */
  byok?: LlmByokCredentials;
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
}): { engine: "legacy"; model: null } | { engine: "mastra"; model: AgentV2Model } {
  const engine = input.agentEngine ?? "mastra";
  if (engine === "legacy") return { engine, model: null };
  return { engine, model: DEFAULT_AGENT_V2_MODEL };
}

/**
 * Provider and protocol come from `resolveLlmProvider`, the same rule every LLM feature uses:
 * Cloud runs DeepSeek; self-host runs whichever of its OpenAI-compatible or Anthropic-compatible
 * key is configured.
 */
export function createMastraModel(
  _modelChoice: AgentV2Model,
  env: MastraModelEnv,
  baseOptions: MastraModelOptions = {},
): MastraModelConfig {
  let options = isDesktopCloud()
    ? { ...baseOptions, fetchModel: desktopClient().llmFetch }
    : baseOptions;
  if (isSelfHostMode() && options.resolveImageDataUrl) {
    const fetchModel = withLocalImages(options.fetchModel ?? fetch, options.resolveImageDataUrl);
    options = { ...options, fetchModel };
  }
  const choice = resolveLlmProvider(env, options.byok);
  if (!choice) throw new LlmNotConfiguredError(`[Agent V2] ${LLM_NOT_CONFIGURED_MESSAGE}`);
  if (choice.vendor === "anthropic") return createAnthropicCompatibleModel(choice, options);
  if (choice.vendor === "openai") return createOpenAICompatibleModel(choice, options);
  return createDeepSeekModel(choice, env, options);
}

function createAnthropicCompatibleModel(
  choice: LlmProviderChoice,
  options: MastraModelOptions,
): MastraModelConfig {
  const apiKey = choice.apiKey;
  const rawBaseUrl = choice.baseURL || "https://api.anthropic.com";
  const isOfficialAnthropic = rawBaseUrl.includes("api.anthropic.com");
  const modelName = choice.model || "claude-sonnet-4-6";
  const providerName = isOfficialAnthropic ? "anthropic" : "anthropic-compatible";
  const provider = createAnthropic({
    apiKey,
    authToken: undefined,
    baseURL: toVersionedAnthropicBaseURL(rawBaseUrl),
    name: providerName,
    fetch: options.fetchModel,
  });
  const model = provider.messages(modelName);
  return {
    identity: {
      provider: providerName,
      protocol: "anthropic-messages",
      model: modelName,
    },
    model: options.resolveImageDataUrl
      ? wrapLanguageModel({ model, middleware: inlineImageErrorMiddleware })
      : model,
  };
}

function createOpenAICompatibleModel(
  choice: LlmProviderChoice,
  options: MastraModelOptions,
): MastraModelConfig {
  const apiKey = choice.apiKey;
  const baseURL = normalizeOpenAICompatibleBaseURL(choice.baseURL);
  const modelName = choice.model || "gpt-4o";
  const providerName = resolveOpenAICompatibleProviderName(baseURL);
  const provider = createOpenAI({
    apiKey,
    baseURL,
    fetch: (input, init) => deepSeekFetch(input, init, options),
    name: providerName,
  });
  const model = provider.chat(modelName);
  return {
    identity: {
      provider: providerName,
      protocol: "openai-chat-completions",
      model: modelName,
    },
    model: options.resolveImageDataUrl
      ? wrapLanguageModel({ model, middleware: inlineImageErrorMiddleware })
      : model,
  };
}

function normalizeOpenAICompatibleBaseURL(configuredBaseURL: string | undefined): string {
  const trimmed = configuredBaseURL?.trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_OPENAI_BASE_URL;
  try {
    const url = new URL(trimmed);
    if (url.pathname === "" || url.pathname === "/") {
      return `${url.origin}/v1`;
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

function resolveOpenAICompatibleProviderName(baseURL: string): string {
  try {
    const hostname = new URL(baseURL).hostname.toLowerCase();
    if (hostname === "api.deepseek.com") return "deepseek";
    if (hostname === "api.openai.com") return "openai";
  } catch {
    // Fall back to generic label for unparseable URLs
  }
  return "openai-compatible";
}

function createDeepSeekModel(
  choice: LlmProviderChoice,
  env: MastraModelEnv,
  options: MastraModelOptions,
): MastraModelConfig {
  const modelName = choice.model ?? env.DEEPSEEK_MODEL;
  const protocol =
    env.AGENT_V2_DEEPSEEK_PROTOCOL === "openai-chat-completions"
      ? ("openai-chat-completions" as const)
      : ("openai-responses" as const);
  const provider = createOpenAI({
    apiKey: choice.apiKey,
    baseURL: normalizeDeepSeekBaseURL(choice.baseURL, protocol),
    fetch: (input, init) => deepSeekFetch(input, init, options),
    name: "deepseek",
  });
  const model =
    protocol === "openai-responses" ? provider.responses(modelName) : provider.chat(modelName);
  return {
    identity: {
      provider: "deepseek",
      protocol,
      model: modelName,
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
      const rawResponse = await transport(input, request);
      const response = await withCacheHitUsage(rawResponse);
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
