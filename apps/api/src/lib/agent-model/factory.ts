import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { createAnthropicMessagesAdapter } from "./anthropic-adapter";
import { desktopChatAdapter } from "./desktop-chat";
import {
  LLM_NOT_CONFIGURED_MESSAGE,
  type LlmByokCredentials,
  LlmNotConfiguredError,
  type LlmProviderEnv,
  resolveLlmProvider,
} from "./llm-provider";
import { createOpenAIResponsesAdapter } from "./openai-responses-adapter";
import type { AgentImageResolver } from "./remote-image-retry";
import type { AgentModelAdapter } from "./types";

const DEFAULT_ANTHROPIC_ORIGIN = "https://api.anthropic.com";
const DEEPSEEK_RESPONSES_ORIGIN = "https://api.deepseek.com";
const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-4-6";
const DEEPSEEK_VISION_MODEL = "deepseek-flash";
const MODEL_REQUEST_TIMEOUT_MS = 180_000;

export interface AgentModelFactoryEnv extends LlmProviderEnv {
  AGENT_MODEL_PROVIDER?: string;
}

/**
 * Legacy-engine adapter. The provider comes from `resolveLlmProvider`; OpenAI-compatible and
 * DeepSeek keys use the Responses transport, Anthropic-compatible keys use Messages.
 */
export function createAgentModelAdapter(
  env: AgentModelFactoryEnv,
  byok?: LlmByokCredentials,
  resolveImage?: AgentImageResolver,
): AgentModelAdapter {
  const choice = resolveLlmProvider(env, byok);
  if (!choice) throw new LlmNotConfiguredError(`[Agent Model] ${LLM_NOT_CONFIGURED_MESSAGE}`);

  if (choice.source === "cloud") return desktopChatAdapter(resolveImage);
  if (choice.vendor === "openai") {
    const baseURL = normalizeOpenAIBaseURL(choice.baseURL);
    const client = new OpenAI({
      apiKey: choice.apiKey,
      baseURL,
      timeout: MODEL_REQUEST_TIMEOUT_MS,
    });
    return createOpenAIResponsesAdapter({
      client,
      model: choice.model || "gpt-4o",
      provider: resolveOpenAIProvider(baseURL),
    });
  }

  if (choice.vendor === "deepseek") {
    const client = new OpenAI({
      apiKey: choice.apiKey,
      baseURL: DEEPSEEK_RESPONSES_ORIGIN,
      timeout: MODEL_REQUEST_TIMEOUT_MS,
    });
    return createOpenAIResponsesAdapter({
      client,
      model: DEEPSEEK_VISION_MODEL,
      provider: "deepseek",
    });
  }

  const provider = resolveProvider(env.AGENT_MODEL_PROVIDER, choice.baseURL);
  const baseURL = normalizeBaseURL(choice.baseURL);
  const client = new Anthropic({
    apiKey: choice.apiKey,
    authToken: null,
    baseURL,
    timeout: MODEL_REQUEST_TIMEOUT_MS,
  });

  return createAnthropicMessagesAdapter({
    client,
    model: choice.model || DEFAULT_ANTHROPIC_MODEL,
    provider,
  });
}

export function formatAgentModelBaseURLForLogs(
  configuredBaseURL: string | undefined,
  protocol: "anthropic-messages" | "openai-responses" = "openai-responses",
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
