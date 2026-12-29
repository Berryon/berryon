import { desktopClient } from "../desktop-cloud-client";
import { isAiSourceUnchosen, isDesktopCloud } from "../desktop-cloud-session";
import { isSelfHostMode } from "../self-host-mode";

/**
 * All server LLM calls share this provider and protocol resolver. Self-host BYOK checks
 * OpenAI, DeepSeek, then Anthropic. Env priority is DeepSeek → OpenAI on Cloud and
 * OpenAI → DeepSeek → Anthropic on self-host. DeepSeek has its own transport and web tools.
 */
type LlmVendor = "deepseek" | "openai" | "anthropic";

export interface LlmProviderChoice {
  vendor: LlmVendor;
  /** Wire protocol family: DeepSeek and OpenAI-compatible endpoints share "openai". */
  protocol: "openai" | "anthropic";
  source: "byok" | "env" | "cloud";
  apiKey: string;
  /** Unset means the consumer applies its own default endpoint. */
  baseURL?: string;
  /** Unset means the consumer applies its own default model (only possible for BYOK OpenAI). */
  model?: string;
}

export interface LlmProviderEnv {
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_BASE_URL?: string;
  ANTHROPIC_MODEL?: string;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_BASE_URL?: string;
  DEEPSEEK_MODEL?: string;
  OPENAI_API_KEY?: string;
  OPENAI_BASE_URL?: string;
  OPENAI_MODEL?: string;
}

/** Per-user keys saved in Settings (self-host BYOK). */
export interface LlmByokCredentials {
  blockedProviders?: Partial<Record<LlmVendor | "apimart" | "fal", string>>;
  anthropicApiKey?: string;
  anthropicBaseUrl?: string;
  anthropicModel?: string;
  deepseekApiKey?: string;
  deepseekBaseUrl?: string;
  deepseekModel?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
}

const OFFICIAL_LLM_ENDPOINTS = {
  deepseek: { baseURL: "https://api.deepseek.com", model: "deepseek-chat" },
  anthropic: { baseURL: "https://api.anthropic.com", model: "claude-sonnet-4-6" },
  openai: { baseURL: "https://api.openai.com/v1" },
} as const;

function clean(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}

function isLoopbackBaseUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const hostname = new URL(rawUrl).hostname.toLowerCase();
    return (
      hostname === "127.0.0.1" ||
      hostname === "localhost" ||
      hostname === "[::1]" ||
      hostname === "::1"
    );
  } catch {
    return false;
  }
}

function resolveByok(byok: LlmByokCredentials | undefined): LlmProviderChoice | null {
  const openaiKey = clean(byok?.openaiApiKey);
  const openaiBaseUrl = clean(byok?.openaiBaseUrl);
  if (openaiKey || isLoopbackBaseUrl(openaiBaseUrl)) {
    return {
      vendor: "openai",
      protocol: "openai",
      source: "byok",
      apiKey: openaiKey ?? "berryon-local",
      baseURL: openaiBaseUrl ?? OFFICIAL_LLM_ENDPOINTS.openai.baseURL,
      model: clean(byok?.openaiModel),
    };
  }
  const deepseekKey = clean(byok?.deepseekApiKey);
  if (deepseekKey) {
    return {
      vendor: "deepseek",
      protocol: "openai",
      source: "byok",
      apiKey: deepseekKey,
      baseURL: clean(byok?.deepseekBaseUrl) ?? OFFICIAL_LLM_ENDPOINTS.deepseek.baseURL,
      model: clean(byok?.deepseekModel) ?? OFFICIAL_LLM_ENDPOINTS.deepseek.model,
    };
  }
  const anthropicKey = clean(byok?.anthropicApiKey);
  if (anthropicKey) {
    return {
      vendor: "anthropic",
      protocol: "anthropic",
      source: "byok",
      apiKey: anthropicKey,
      baseURL: clean(byok?.anthropicBaseUrl) ?? OFFICIAL_LLM_ENDPOINTS.anthropic.baseURL,
      model: clean(byok?.anthropicModel) ?? OFFICIAL_LLM_ENDPOINTS.anthropic.model,
    };
  }
  return null;
}

/** Returns the provider this deployment (and optionally this user) should use, or null. */
export function resolveLlmProvider(
  env: LlmProviderEnv,
  byok?: LlmByokCredentials,
  options: { selfHost?: boolean } = {},
): LlmProviderChoice | null {
  if (isDesktopCloud())
    return {
      source: "cloud",
      vendor: "openai",
      protocol: "openai",
      baseURL: desktopClient().llmBase,
      apiKey: "desktop",
      model: "berryon-agent",
    };
  if (isAiSourceUnchosen()) return null;
  const fromByok = resolveByok(byok);
  if (fromByok) return fromByok;
  const blocked = byok?.blockedProviders;

  const deepseekKey = blocked?.deepseek ? undefined : clean(env.DEEPSEEK_API_KEY);
  const deepseek: LlmProviderChoice | null = deepseekKey
    ? {
        vendor: "deepseek",
        protocol: "openai",
        source: "env",
        apiKey: deepseekKey,
        baseURL: clean(env.DEEPSEEK_BASE_URL),
        model: clean(env.DEEPSEEK_MODEL),
      }
    : null;
  const openaiKey = blocked?.openai ? undefined : clean(env.OPENAI_API_KEY);
  const openai: LlmProviderChoice | null = openaiKey
    ? {
        vendor: "openai",
        protocol: "openai",
        source: "env",
        apiKey: openaiKey,
        baseURL: clean(env.OPENAI_BASE_URL),
        model: clean(env.OPENAI_MODEL),
      }
    : null;
  const selfHost = options.selfHost ?? isSelfHostMode();
  const openaiCompatible = selfHost ? (openai ?? deepseek) : (deepseek ?? openai);
  if (openaiCompatible) return openaiCompatible;

  const anthropicKey = selfHost && !blocked?.anthropic ? clean(env.ANTHROPIC_API_KEY) : undefined;
  if (anthropicKey) {
    return {
      vendor: "anthropic",
      protocol: "anthropic",
      source: "env",
      apiKey: anthropicKey,
      baseURL: clean(env.ANTHROPIC_BASE_URL),
      model: clean(env.ANTHROPIC_MODEL),
    };
  }
  const error = blocked?.openai ?? blocked?.deepseek ?? blocked?.anthropic;
  if (error) throw new Error(error);
  return null;
}

export const LLM_NOT_CONFIGURED_MESSAGE =
  "No LLM provider is configured. Set DEEPSEEK_API_KEY, OPENAI_API_KEY (with OPENAI_BASE_URL and OPENAI_MODEL), or ANTHROPIC_API_KEY (with ANTHROPIC_BASE_URL and ANTHROPIC_MODEL), or add your own key in Settings.";

export class LlmNotConfiguredError extends Error {}
