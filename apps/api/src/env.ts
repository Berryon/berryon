/**
 * Environment configuration — single source of truth.
 *
 * Parses `process.env` with a Zod schema at import time and exports a
 * validated `env` singleton. Any module can `import { env } from "../env"`.
 *
 * `.env` loading is NOT this module's concern. It happens before any app
 * code runs, via the `--import ./src/bootstrap.ts` flag passed to tsx in
 * development. In production, the hosting platform populates `process.env`
 * before the Node process starts, so no dotenv is needed at all.
 *
 * Consumers: just use `env`. Do not wrap or re-parse.
 */

import { MEDIA_CANONICAL_CDN_HOST, MEDIA_CONSOLIDATED_BUCKET } from "@repo/shared";
import { z } from "zod";
import { allowedOriginsEnv } from "./lib/allowed-origins";

const optionalUrlEnv = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().url().optional(),
);

const optionalStringEnv = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().optional(),
);

const optionalServiceTokenEnv = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().trim().min(32).optional(),
);

const envSchema = z
  .object({
    DATABASE_URL: z.string().url(),
    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
    BETTER_AUTH_URL: optionalUrlEnv,
    FRONTEND_URL: z.string().url().default("http://localhost:5173"),
    MARKETING_URL: z.string().url().default("https://berryon.ai"),
    ALLOWED_ORIGINS: allowedOriginsEnv,
    PORT: z.coerce.number().default(3000),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    // OAuth providers (optional in development, required in production)
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    DISCORD_CLIENT_ID: z.string().trim().optional(),
    DISCORD_CLIENT_SECRET: z.string().trim().optional(),
    // Email delivery for passwordless auth
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().default("noreply@berryon.ai"),
    // Stripe keys are optional in development, required in production
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    STRIPE_SUBSCRIPTION_WEBHOOK_SECRET: z.string().optional(),
    // Stripe Price IDs per credit pack. Use Test-mode IDs in dev / staging
    // and Live-mode IDs in production. When unset, checkout falls back to
    // dynamic `price_data` (still works, but the order is not linked to a
    // persistent Stripe Product on the dashboard).
    STRIPE_PRICE_STARTER: z.string().optional(),
    STRIPE_PRICE_PROFESSIONAL: z.string().optional(),
    STRIPE_PRICE_ENTERPRISE: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_STARTER_MONTHLY: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_STARTER_ANNUAL: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_CREATOR_MONTHLY: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_CREATOR_ANNUAL: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_PRO_ANNUAL: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_STUDIO_MONTHLY: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_STUDIO_ANNUAL: z.string().optional(),
    // Shared by subscription and one-time credit-pack checkout.
    STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID: z.string().optional(),
    // Mock session bypass (active only when NODE_ENV=development or SELF_HOST_MODE=true; keep false on networked hosts)
    DEV_MOCK_SESSION: z
      .string()
      .transform((v) => v === "true" || v === "1")
      .prefault("false"),
    // fal.ai API key (for SeedDream, Flux, etc.)
    FAL_KEY: z.string().optional(),
    // APIMart API key/base URL (for async image/video supplier adapters)
    APIMART_API_KEY: z.string().optional(),
    APIMART_BASE_URL: z.string().url().default("https://api.apimart.ai"),
    // Replicate API token (for Qwen-Image-Layered and other Replicate-hosted models)
    REPLICATE_API_TOKEN: z.string().optional(),
    // Optional isolated LayerD service used by Decompose Lab. Keeping Python /
    // PyTorch outside the main worker avoids inflating its cold start.
    LAYERD_SERVICE_URL: optionalUrlEnv,
    LAYERD_SERVICE_TOKEN: z.string().optional(),
    // Anthropic API key for AI Agent chat (direct or proxy)
    ANTHROPIC_API_KEY: z.string().optional(),
    // Legacy adapter transport. Agent entry points default to DeepSeek Responses.
    AGENT_MODEL_PROTOCOL: z
      .enum(["anthropic-messages", "openai-responses"])
      .default("openai-responses"),
    // Independent V2 transport rollback switch. The legacy runtime keeps its own protocol.
    AGENT_V2_DEEPSEEK_PROTOCOL: z
      .enum(["openai-chat-completions", "openai-responses"])
      .default("openai-responses"),
    // Actual model vendor when the transport uses the Anthropic Messages protocol
    AGENT_MODEL_PROVIDER: z.string().optional(),
    // Anthropic API base URL (e.g. for proxies like minimaxi)
    ANTHROPIC_BASE_URL: z.string().url().optional(),
    // Claude model name for AI Agent chat
    ANTHROPIC_MODEL: z.string().default("claude-sonnet-4-6"),
    // Server-side Agent model and Search/Fetch credentials. Never expose through VITE_*.
    DEEPSEEK_API_KEY: z.string().trim().optional(),
    // OpenAI-compatible DeepSeek endpoint used only by the Agent V2 pilot.
    DEEPSEEK_BASE_URL: optionalUrlEnv,
    DEEPSEEK_MODEL: z.string().default("deepseek-flash"),
    // OpenAI-compatible LLM configuration (OpenAI, DeepSeek, OpenRouter, Ollama, etc.)
    OPENAI_API_KEY: optionalStringEnv,
    OPENAI_BASE_URL: optionalUrlEnv,
    OPENAI_MODEL: z.preprocess((v) => (v === "" ? undefined : v), z.string().default("gpt-4o")),
    // Beta mode: enables the invite code gate
    BETA_MODE: z
      .string()
      .transform((v) => v === "true" || v === "1")
      .prefault("false"),
    // Admin configuration (comma-separated email addresses)
    ADMIN_EMAILS: z.string().optional(),
    // Optional local automation credential. Store only the SHA-256 hex digest in production env.
    ADMIN_AUTOMATION_TOKEN_SHA256: z.string().optional(),
    // Cloudflare Turnstile verification
    TURNSTILE_SECRET_KEY: z.string().optional(),
    TURNSTILE_EXPECTED_HOSTNAME: z.string().optional(),
    // Cloudflare R2 configuration
    R2_ACCOUNT_ID: z.string().optional(),
    R2_ACCESS_KEY_ID: z.string().optional(),
    R2_SECRET_ACCESS_KEY: z.string().optional(),
    R2_BUCKET: z.string().default(MEDIA_CONSOLIDATED_BUCKET),
    R2_CDN_DOMAIN: z.string().default(MEDIA_CANONICAL_CDN_HOST),
    GENERATION_MEDIA_R2_BUCKET: z.string().default(MEDIA_CONSOLIDATED_BUCKET),
    // Self-host & generic S3 / RustFS configuration
    SELF_HOST_MODE: z
      .string()
      .transform((v) => v === "true" || v === "1")
      .prefault("false"),
    S3_ENDPOINT: optionalUrlEnv,
    S3_PRESIGN_ENDPOINT: optionalUrlEnv,
    S3_PUBLIC_URL: optionalUrlEnv,
    S3_BUCKET_NAME: optionalStringEnv,
    S3_ACCESS_KEY_ID: optionalStringEnv,
    S3_SECRET_ACCESS_KEY: optionalStringEnv,
    S3_REGION: z.preprocess((v) => (v === "" ? undefined : v), z.string().default("us-east-1")),
    S3_FORCE_PATH_STYLE: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.enum(["true", "false"]).default("false"),
    ),
    BYOK_ENCRYPTION_KEY: optionalStringEnv,
    // Generation/payment runtime migration. The default preserves the standalone Worker.
    GENERATION_EXECUTION_ENGINE: z
      .enum(["legacy_worker", "cloudflare_workflow", "canary"])
      .default("legacy_worker"),
    // Shared API-to-runtime dispatch configuration for generation and payment notifications.
    // Optional while the legacy Worker is active.
    GENERATION_RUNTIME_URL: optionalUrlEnv,
    GENERATION_RUNTIME_SERVICE_TOKEN: optionalServiceTokenEnv,
    // Agent diagnostic log storage (request snapshots). Defaults to the media bucket
    // when unset; production should point this at the dedicated agent-log bucket.
    AGENT_LOG_R2_BUCKET: z.string().optional(),
    // Sentry error monitoring (optional; disabled when SENTRY_DSN is unset)
    SENTRY_DSN: optionalUrlEnv,
    SENTRY_ENVIRONMENT: z.string().optional(),
    SENTRY_RELEASE: z.string().optional(),
    SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0),
  })
  .superRefine((values, context) => {
    if (!values.BETTER_AUTH_URL && !(values.NODE_ENV === "production" && values.ALLOWED_ORIGINS)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["BETTER_AUTH_URL"],
        message: "BETTER_AUTH_URL is required unless production ALLOWED_ORIGINS is configured",
      });
    }
    if (values.GENERATION_EXECUTION_ENGINE === "legacy_worker") return;

    if (!values.GENERATION_RUNTIME_URL) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["GENERATION_RUNTIME_URL"],
        message:
          "GENERATION_RUNTIME_URL is required when GENERATION_EXECUTION_ENGINE is cloudflare_workflow or canary",
      });
    }

    if (!values.GENERATION_RUNTIME_SERVICE_TOKEN) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["GENERATION_RUNTIME_SERVICE_TOKEN"],
        message:
          "GENERATION_RUNTIME_SERVICE_TOKEN is required when GENERATION_EXECUTION_ENGINE is cloudflare_workflow or canary",
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Under portless, derive BETTER_AUTH_URL / FRONTEND_URL from the injected
 * PORTLESS_URL (e.g. "https://api.berryon.localhost"). Runs before Zod
 * validation so the schema still enforces types.
 */
function applyPortlessDefaults(): void {
  const portlessUrl = process.env.PORTLESS_URL;
  if (!portlessUrl) return;

  if (!process.env.BETTER_AUTH_URL) {
    process.env.BETTER_AUTH_URL = portlessUrl;
  }

  // FRONTEND_URL = drop the "api" hostname segment (which lives at the
  // start for the main worktree and one segment in for linked worktrees).
  // e.g. "https://api.berryon.localhost" → "https://berryon.localhost"
  //      "https://fix-ui.api.berryon.localhost" → "https://fix-ui.berryon.localhost"
  if (!process.env.FRONTEND_URL) {
    try {
      const url = new URL(portlessUrl);
      url.hostname = url.hostname.replace(/(^|\.)api\./, "$1");
      process.env.FRONTEND_URL = url.origin;
    } catch {
      // Invalid URL — skip derivation, let Zod catch it
    }
  }

  if (!process.env.MARKETING_URL) {
    try {
      const url = new URL(portlessUrl);
      url.hostname = url.hostname.replace(/(^|\.)api\./, "$1marketing.");
      process.env.MARKETING_URL = url.origin;
    } catch {
      // Invalid URL — skip derivation, let Zod catch it
    }
  }
}

function parse(): Env {
  applyPortlessDefaults();
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error("❌ Invalid environment variables:");
    console.error(result.error.flatten().fieldErrors);
    throw new Error("Invalid environment variables");
  }
  return result.data;
}

/**
 * Validated, cached environment singleton. Safe to import anywhere.
 */
export const env: Env = parse();
