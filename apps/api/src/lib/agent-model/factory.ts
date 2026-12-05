import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { createAnthropicMessagesAdapter } from "./anthropic-adapter";
import { createOpenAIResponsesAdapter } from "./openai-responses-adapter";
import type { AgentModelAdapter } from "./types";

const DEFAULT_ANTHROPIC_ORIGIN = "https://api.anthropic.com";
const DEEPSEEK_RESPONSES_ORIGIN = "https://api.deepseek.com";
const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
const DEEPSEEK_VISION_MODEL = "deepseek-flash";
const MODEL_REQUEST_TIMEOUT_MS = 180_000;

export interface AgentModelFactoryEnv {
  AGENT_MODEL_PROTOCOL?: "anthropic-messages" | "openai-responses";
  AGENT_MODEL_PROVIDER?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_BASE_URL?: string;
  ANTHROPIC_MODEL: string;
  DEEPSEEK_API_KEY?: string;
  OPENAI_API_KEY?: string;
  OPENAI_BASE_URL?: string;
  OPENAI_MODEL?: string;
}

export function createAgentModelAdapter(env: AgentModelFactoryEnv): AgentModelAdapter {
  if ((env.AGENT_MODEL_PROTOCOL ?? "openai-responses") === "openai-responses") {
    const deepseekKey = env.DEEPSEEK_API_KEY?.trim();
    const openaiKey = env.OPENAI_API_KEY?.trim();
    if (!deepseekKey && openaiKey) {
      const baseURL = normalizeOpenAIBaseURL(env.OPENAI_BASE_URL);
      const model = env.OPENAI_MODEL?.trim() || "gpt-4o";
      const client = new OpenAI({
        apiKey: openaiKey,
        baseURL,
        timeout: MODEL_REQUEST_TIMEOUT_MS,
      });
      return createOpenAIResponsesAdapter({
        client,
        model,
        provider: resolveOpenAIProvider(baseURL),
      });
    }
    if (!deepseekKey) {
      throw new Error("[Agent Model] DEEPSEEK_API_KEY is required");
    }
    const client = new OpenAI({
      apiKey: deepseekKey,
      baseURL: DEEPSEEK_RESPONSES_ORIGIN,
      timeout: MODEL_REQUEST_TIMEOUT_MS,
    });
    return createOpenAIResponsesAdapter({
      client,
      model: DEEPSEEK_VISION_MODEL,
      provider: "deepseek",
    });
  }

  if (!env.ANTHROPIC_API_KEY) {
    throw new Error("[Agent Model] ANTHROPIC_API_KEY is required");
  }

  const provider = resolveProvider(env.AGENT_MODEL_PROVIDER, env.ANTHROPIC_BASE_URL);
  const baseURL = normalizeBaseURL(env.ANTHROPIC_BASE_URL);
  const client = new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY,
    authToken: null,
    baseURL,
    timeout: MODEL_REQUEST_TIMEOUT_MS,
  });

  return createAnthropicMessagesAdapter({ client, model: env.ANTHROPIC_MODEL, provider });
}

export function formatAgentModelBaseURLForLogs(
  configuredBaseURL: string | undefined,
  protocol: AgentModelFactoryEnv["AGENT_MODEL_PROTOCOL"] = "openai-responses",
): string {
  if (protocol === "openai-responses") return DEEPSEEK_RESPONSES_ORIGIN;
  try {
    const url = new URL(normalizeBaseURL(configuredBaseURL));
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    const path = url.pathname.replace(/\/+$/, "");
    return `${url.origin}${path}`;
  } catch {
    return "(invalid endpoint)";
  }
}

function resolveProvider(
  explicitProvider: string | undefined,
  baseURL: string | undefined,
): string {
  const normalizedProvider = explicitProvider?.trim();
  if (normalizedProvider) return normalizedProvider;
  if (!baseURL) return "anthropic";

  try {
    return new URL(baseURL).origin === DEFAULT_ANTHROPIC_ORIGIN
      ? "anthropic"
      : "anthropic-compatible";
  } catch {
    return "anthropic-compatible";
  }
}

function normalizeBaseURL(configuredBaseURL: string | undefined): string {
  if (!configuredBaseURL) return DEFAULT_ANTHROPIC_ORIGIN;

  const withoutTrailingSlashes = configuredBaseURL.replace(/\/+$/, "");
  try {
    const url = new URL(withoutTrailingSlashes);
    if (url.origin === DEFAULT_ANTHROPIC_ORIGIN && ["/", "/v1"].includes(url.pathname)) {
      return DEFAULT_ANTHROPIC_ORIGIN;
    }
  } catch {
    // The environment schema validates URLs before production calls this factory.
  }

  return withoutTrailingSlashes;
}

function normalizeOpenAIBaseURL(configuredBaseURL: string | undefined): string {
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

function resolveOpenAIProvider(baseURL: string): string {
  try {
    const hostname = new URL(baseURL).hostname.toLowerCase();
    if (hostname === "api.openai.com") return "openai";
    if (hostname === "api.deepseek.com") return "deepseek";
  } catch {
    // Fall back to generic label for unparseable URLs
  }
  return "openai-compatible";
}
