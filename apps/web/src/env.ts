import { z } from "zod";

const optionalUrlEnv = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().url().optional(),
);

const envSchema = z.object({
  VITE_API_URL: z.string().url().default("http://localhost:3060"),
  // Development mock session (set to "true" to enable)
  VITE_DEV_MOCK_SESSION: z
    .string()
    .transform((v) => v === "true" || v === "1")
    .optional()
    .default("false"),
  // Community join URLs
  VITE_DISCORD_URL: z.string().url().optional().default("https://discord.gg/wtGHrbnwUF"),
  VITE_GOOGLE_CLIENT_ID: z.string().optional().default(""),
  VITE_TURNSTILE_ENABLED: z
    .string()
    .transform((v) => v === "true" || v === "1")
    .optional()
    .default("false"),
  VITE_TURNSTILE_SITE_KEY: z.string().optional().default(""),
  // Sentry error monitoring (optional; disabled when DSN is unset)
  VITE_SENTRY_DSN: optionalUrlEnv,
  VITE_SENTRY_ENVIRONMENT: z.string().optional(),
  VITE_SENTRY_TRACES_SAMPLE_RATE: z.string().optional(),
});

export type ClientEnv = z.infer<typeof envSchema>;

/**
 * Validates and returns environment variables for the frontend
 * Vite exposes env vars through import.meta.env
 */
function validateEnv(): ClientEnv {
  const viteEnv = (import.meta as ImportMeta & { env?: unknown }).env ?? {};
  const result = envSchema.safeParse(viteEnv);

  if (!result.success) {
    console.error("❌ Invalid environment variables:");
    console.error(result.error.flatten().fieldErrors);
    throw new Error("Invalid environment variables");
  }

  return result.data;
}

export const env = validateEnv();
