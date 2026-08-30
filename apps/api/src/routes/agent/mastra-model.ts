import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import type { AgentModelIdentity, AgentModelSessionRequest } from "../../lib/agent-model/types";

export const AGENT_V2_MODELS = ["minimax-m3", "deepseek-v4-flash-vision"] as const;
export type AgentV2Model = (typeof AGENT_V2_MODELS)[number];
export const DEFAULT_AGENT_V2_MODEL: AgentV2Model = "deepseek-v4-flash-vision";
const DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com";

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

export function getDeepSeekOptions(
  requiredToolName?: string,
  protocol: AgentModelIdentity["protocol"] = "openai-chat-completions",
  hasVisualInput = false,
) {
  const reasoningEffort =
    requiredToolName || (protocol === "openai-responses" && hasVisualInput) ? "none" : "low";
  return {
    openai: {
      reasoningEffort,
      ...(protocol === "openai-responses" ? { forceReasoning: true, store: false } : {}),
    },
  };
}

export function deepSeekStep(
  identity: AgentModelIdentity,
  requiredToolName?: string,
  hasVisualInput = false,
) {
  return identity.provider === "deepseek"
    ? { providerOptions: getDeepSeekOptions(requiredToolName, identity.protocol, hasVisualInput) }
    : {};
}

export function hasImageInput(messages: AgentModelSessionRequest["initialMessages"]) {
  return messages.some(
    (message) =>
      Array.isArray(message.content) && message.content.some((block) => block.type === "image"),
  );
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
): MastraModelConfig {
  if (modelChoice === "minimax-m3") return createMiniMaxModel(env);
  return createDeepSeekModel(env);
}

function createMiniMaxModel(env: MastraModelEnv): MastraModelConfig {
  if (!env.ANTHROPIC_API_KEY || !env.ANTHROPIC_BASE_URL) {
    throw new Error("[Agent V2] MiniMax Anthropic-compatible endpoint is not configured");
  }
  const provider = createAnthropic({
    apiKey: env.ANTHROPIC_API_KEY,
    authToken: undefined,
    baseURL: toVersionedAnthropicBaseURL(env.ANTHROPIC_BASE_URL),
    name: "minimax",
  });
  return {
    identity: {
      provider: "minimax",
      protocol: "anthropic-messages",
      model: env.ANTHROPIC_MODEL,
    },
    model: provider.messages(env.ANTHROPIC_MODEL),
  };
}

function createDeepSeekModel(env: MastraModelEnv): MastraModelConfig {
  if (!env.DEEPSEEK_API_KEY) {
    throw new Error("[Agent V2] DeepSeek OpenAI-compatible endpoint is not configured");
  }
  const protocol =
    env.AGENT_V2_DEEPSEEK_PROTOCOL === "openai-chat-completions"
      ? ("openai-chat-completions" as const)
      : ("openai-responses" as const);
  const provider = createOpenAI({
    apiKey: env.DEEPSEEK_API_KEY,
    baseURL: normalizeDeepSeekBaseURL(env.DEEPSEEK_BASE_URL, protocol),
    fetch: deepSeekFetch,
    name: "deepseek",
  });
  return {
    identity: {
      provider: "deepseek",
      protocol,
      model: env.DEEPSEEK_MODEL,
    },
    model:
      protocol === "openai-responses"
        ? provider.responses(env.DEEPSEEK_MODEL)
        : provider.chat(env.DEEPSEEK_MODEL),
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
  init?: Parameters<typeof fetch>[1],
) {
  let request = init;
  if (typeof init?.body === "string") {
    const body = JSON.parse(init.body) as Record<string, unknown>;
    if (body.reasoning_effort === "none") {
      body.reasoning_effort = undefined;
      body.thinking = { type: "disabled" };
      request = { ...init, body: JSON.stringify(body) };
    }
  }
  const response = await fetch(input, request);
  if (!(await isRetryableRemoteImageFailure(response))) return response;
  return fetch(input, request);
}

async function isRetryableRemoteImageFailure(response: Response): Promise<boolean> {
  if (response.status !== 400) return false;
  const body = await response.clone().text();
  return /Failed to download image from https:\/\//i.test(body);
}

function toVersionedAnthropicBaseURL(baseURL: string): string {
  const normalized = baseURL.replace(/\/+$/, "");
  return normalized.endsWith("/v1") ? normalized : `${normalized}/v1`;
}
