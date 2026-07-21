import Anthropic from "@anthropic-ai/sdk";
import { createAnthropicMessagesAdapter } from "./anthropic-adapter";
import type { AgentModelAdapter } from "./types";

const DEFAULT_ANTHROPIC_ORIGIN = "https://api.anthropic.com";
const MODEL_REQUEST_TIMEOUT_MS = 180_000;

export interface AgentModelFactoryEnv {
  AGENT_MODEL_PROVIDER?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_BASE_URL?: string;
  ANTHROPIC_MODEL: string;
}

export function createAgentModelAdapter(env: AgentModelFactoryEnv): AgentModelAdapter {
  if (!env.ANTHROPIC_API_KEY) {
    throw new Error("[Agent Model] ANTHROPIC_API_KEY is required");
  }

  const provider = resolveProvider(env.AGENT_MODEL_PROVIDER, env.ANTHROPIC_BASE_URL);
  const client = new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY,
    ...(env.ANTHROPIC_BASE_URL ? { baseURL: env.ANTHROPIC_BASE_URL } : {}),
    timeout: MODEL_REQUEST_TIMEOUT_MS,
  });

  return createAnthropicMessagesAdapter({ client, model: env.ANTHROPIC_MODEL, provider });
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
