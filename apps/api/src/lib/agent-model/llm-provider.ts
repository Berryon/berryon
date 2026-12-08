import { isSelfHostMode } from "../self-host-mode";

/**
 * The one rule for choosing the LLM provider and wire protocol.
 *
 * Every server-side LLM feature (Agent, brand-manual extraction, Flow AI, point recognition,
 * resumed questions, deliverable turns, ...) asks this module instead of reading provider keys
 * itself, so a deployment configured with one provider uses that provider everywhere.
 *
 * Order, first match wins:
 *   1. BYOK OpenAI-compatible key (self-host only, per user): OpenAI row, then DeepSeek row.
 *   2. BYOK Anthropic-compatible key.
 *   3. Env keys. Berryon Cloud: `DEEPSEEK_API_KEY`, then `OPENAI_API_KEY`.
 *      Self-host: `OPENAI_API_KEY`, then `DEEPSEEK_API_KEY` (an explicit OpenAI-compatible
 *      endpoint wins over a leftover DeepSeek key; Cloud keeps DeepSeek first).
 *   4. Self-host only: env `ANTHROPIC_API_KEY`. Cloud never routes to an Anthropic-compatible
 *      endpoint, so a stray key cannot silently replace DeepSeek.
 *
 * DeepSeek is OpenAI-compatible; it is reported as its own vendor because its transport
 * (Responses vs Chat Completions) and web tools are DeepSeek-specific.
 */
type LlmVendor = "deepseek" | "openai" | "anthropic";

export interface LlmProviderChoice {
  vendor: LlmVendor;
  /** Wire protocol family: DeepSeek and OpenAI-compatible endpoints share "openai". */
  protocol: "openai" | "anthropic";
  source: "byok" | "env";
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

function resolveByok(byok: LlmByokCredentials | undefined): LlmProviderChoice | null {
  // User-supplied keys never inherit server proxy base URLs or proxy-specific models.
  const openaiKey = clean(byok?.openaiApiKey);
  if (openaiKey) {
    return {
      vendor: "openai",
      protocol: "openai",
      source: "byok",
      apiKey: openaiKey,
      baseURL: clean(byok?.openaiBaseUrl) ?? OFFICIAL_LLM_ENDPOINTS.openai.baseURL,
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
  const fromByok = resolveByok(byok);
  if (fromByok) return fromByok;

  const deepseekKey = clean(env.DEEPSEEK_API_KEY);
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
  const openaiKey = clean(env.OPENAI_API_KEY);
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

  const anthropicKey = selfHost ? clean(env.ANTHROPIC_API_KEY) : undefined;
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
  return null;
}

export const LLM_NOT_CONFIGURED_MESSAGE =
  "No LLM provider is configured. Set DEEPSEEK_API_KEY, OPENAI_API_KEY (with OPENAI_BASE_URL and OPENAI_MODEL), or ANTHROPIC_API_KEY (with ANTHROPIC_BASE_URL and ANTHROPIC_MODEL), or add your own key in Settings.";
