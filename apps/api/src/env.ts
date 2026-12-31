/**
 * Use the Zod-validated env singleton directly. Bootstrap loads .env before app imports
 * in development, and the production host populates process.env before Node starts.
 */

import { MEDIA_CANONICAL_CDN_HOST, MEDIA_CONSOLIDATED_BUCKET } from "@repo/shared";
import { z } from "zod";
import { allowedOriginsEnv } from "./lib/allowed-origins";
import { applyDevS3Defaults } from "./lib/dev-s3-defaults";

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
    DB_DRIVER: z.enum(["postgres", "pglite"]).default("postgres"),
    PGLITE_DATA_DIR: optionalStringEnv,
    DATABASE_URL: optionalUrlEnv,
    STORAGE_DRIVER: z.enum(["s3", "fs", "local"]).default("s3"),
    LOCAL_STORAGE_ROOT: optionalStringEnv,
    LOCAL_UPLOAD_SIGNING_SECRET: optionalStringEnv,
    DESKTOP_MODE: z
      .string()
      .transform((v) => v === "true" || v === "1")
      .prefault("false"),
    DESKTOP_AUTH_TOKEN: optionalStringEnv,
    ALLOW_LOCAL_BYOK_URLS: z
      .string()
      .transform((v) => v === "true" || v === "1")
      .prefault("false"),
    FFMPEG_PATH: optionalStringEnv,
    FFPROBE_PATH: optionalStringEnv,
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
    // Price IDs of the remaining legacy subscriptions. Webhooks map them back
    // to a plan; no new subscriptions are sold.
    STRIPE_SUBSCRIPTION_PRICE_STARTER_MONTHLY: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_STARTER_ANNUAL: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_CREATOR_MONTHLY: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_CREATOR_ANNUAL: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_PRO_MONTHLY: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_PRO_ANNUAL: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_STUDIO_MONTHLY: z.string().optional(),
    STRIPE_SUBSCRIPTION_PRICE_STUDIO_ANNUAL: z.string().optional(),
    // Mock session bypass (active only when NODE_ENV=development or SELF_HOST_MODE=true; keep false on networked hosts)
    DEV_MOCK_SESSION: z
      .string()
      .transform((v) => v === "true" || v === "1")
      .prefault("false"),
    FLOW_SERVER_RUNS: z.enum(["true", "false", "canary"]).default("false"),
    GENERATION_PAUSED_MODELS: z.string().optional(),
    // fal.ai API key (for SeedDream, Flux, etc.)
    FAL_KEY: z.string().optional(),
    // APIMart API key/base URL (for async image/video supplier adapters)
    APIMART_API_KEY: z.string().optional(),
    APIMART_BASE_URL: z.string().url().default("https://api.apimart.ai"),
    // Replicate API token (for Qwen-Image-Layered and other Replicate-hosted models)
    REPLICATE_API_TOKEN: z.string().optional(),
    // Anthropic API key for AI Agent chat (direct or proxy)
    ANTHROPIC_API_KEY: z.string().optional(),
    // DeepSeek transport switch (Responses or Chat Completions); Cloud only.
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
    BERRYON_REQUIRE_CLOUD_SECURITY: z
      .string()
      .transform((v) => v === "true" || v === "1")
      .prefault("false"),
    // Self-host & generic S3 / RustFS configuration
    SELF_HOST_MODE: z
      .string()
      .transform((v) => v === "true" || v === "1")
      .prefault("false"),
    UPLOAD_RELAY_ENDPOINT: optionalUrlEnv,
    UPLOAD_RELAY_READ_ENDPOINT: optionalUrlEnv,
    UPLOAD_RELAY_REGION: optionalStringEnv,
    UPLOAD_RELAY_BUCKET: optionalStringEnv,
    UPLOAD_RELAY_ACCESS_KEY_ID: optionalStringEnv,
    UPLOAD_RELAY_SECRET_ACCESS_KEY: optionalStringEnv,
    UPLOAD_RELAY_AUDIENCE: z.preprocess(
      (v) => v || undefined,
      z.enum(["all", "zh", "off"]).default("all"),
    ),
    UPLOAD_RELAY_MAX_BYTES: z.preprocess(
      (v) => v || undefined,
      z.coerce
        .number()
        .int()
        .positive()
        .default(100 * 1024 * 1024),
    ),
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
    PRICING_TARIFF_R2_BUCKET: z.string().optional(),
    PRICING_TARIFFS_R2_DISABLED: z.string().optional(),
    GA_MEASUREMENT_ID: optionalStringEnv,
    GA_API_SECRET: optionalStringEnv,
    // Sentry error monitoring (optional; disabled when SENTRY_DSN is unset)
    SENTRY_DSN: optionalUrlEnv,
    SENTRY_ENVIRONMENT: z.string().optional(),
    SENTRY_RELEASE: z.string().optional(),
    SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0),
  })
  .superRefine((values, context) => {
    if (values.DB_DRIVER === "postgres" && !values.DATABASE_URL) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["DATABASE_URL"],
        message: "DATABASE_URL is required when DB_DRIVER is postgres",
      });
    }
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
  applyDevS3Defaults();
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
