import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
  BETTER_AUTH_URL: z.string().url(),
  FRONTEND_URL: z.string().url().default("http://localhost:5173"),
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  // OAuth providers (optional in development, required in production)
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  // Zeabur Email API (required for magic link auth)
  ZEABUR_EMAIL_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("noreply@berryon.art"),
  // Stripe keys are optional in development, required in production
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  // Development mock session (only works when NODE_ENV=development)
  DEV_MOCK_SESSION: z
    .string()
    .transform((v) => v === "true" || v === "1")
    .default("false"),
  // Vertex AI configuration
  GOOGLE_VERTEX_PROJECT: z.string().optional(),
  GOOGLE_VERTEX_LOCATION: z.string().default("global"),
  // Base64-encoded Google service account JSON (for production, alternative to ADC)
  GOOGLE_CREDENTIALS_BASE64: z.string().optional(),
  // fal.ai API key (for SeedDream, Flux, etc.)
  FAL_KEY: z.string().optional(),
  // Anthropic API key for AI Agent chat (direct or proxy)
  ANTHROPIC_API_KEY: z.string().optional(),
  // Anthropic API base URL (e.g. for proxies like minimaxi)
  ANTHROPIC_BASE_URL: z.string().url().optional(),
  // Claude model name for AI Agent chat
  ANTHROPIC_MODEL: z.string().default("claude-sonnet-4-6"),
  // Beta mode: enables invite code gate and daily credits
  BETA_MODE: z
    .string()
    .transform((v) => v === "true" || v === "1")
    .default("false"),
  // Daily credits granted to each user at the start of their local day.
  // Set to 300 during beta, lower (e.g. 100 or 0) post-launch.
  DAILY_GRANT_CREDITS: z.coerce.number().int().min(0).default(100),
  // Admin configuration (comma-separated email addresses)
  ADMIN_EMAILS: z.string().optional(),
  // Cloudflare R2 configuration
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().default("berryon-medias"),
  R2_CDN_DOMAIN: z.string().default("img.berryon.art"),
});

export type Env = z.infer<typeof envSchema>;

/**
 * When running under portless, derive BETTER_AUTH_URL and FRONTEND_URL
 * from the injected PORTLESS_URL (e.g. "https://api.berryon.localhost").
 *
 * Only fills in values that are not already explicitly set in the environment.
 * This runs before Zod validation so the schema still enforces types.
 */
function applyPortlessDefaults(): void {
  const portlessUrl = process.env.PORTLESS_URL;
  if (!portlessUrl) return;

  // BETTER_AUTH_URL = the API's own public URL
  if (!process.env.BETTER_AUTH_URL) {
    process.env.BETTER_AUTH_URL = portlessUrl;
  }

  // FRONTEND_URL = strip the leading "api." from the hostname
  // e.g. "https://api.berryon.localhost" → "https://berryon.localhost"
  //      "https://fix-ui.api.berryon.localhost" → "https://fix-ui.berryon.localhost"
  if (!process.env.FRONTEND_URL) {
    try {
      const url = new URL(portlessUrl);
      url.hostname = url.hostname.replace(/^api\./, "");
      // Remove trailing slash that URL constructor may add
      process.env.FRONTEND_URL = url.origin;
    } catch {
      // Invalid URL — skip derivation, let Zod catch it
    }
  }
}

/**
 * Validates and returns environment variables
 * Throws an error if validation fails
 */
export function validateEnv(): Env {
  applyPortlessDefaults();

  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error("❌ Invalid environment variables:");
    console.error(result.error.flatten().fieldErrors);
    throw new Error("Invalid environment variables");
  }

  return result.data;
}
