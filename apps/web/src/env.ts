import { z } from "zod";
import { resolveRuntimeApiUrl } from "./lib/runtime-api-url";

const optionalUrlEnv = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().url().optional(),
);

const envSchema = z.object({
  VITE_API_URL: z.union([z.string().url(), z.literal("")]),
  // Development mock session (set to "true" to enable)
  VITE_DEV_MOCK_SESSION: z
    .string()
    .transform((v) => v === "true" || v === "1")
    .optional()
    .prefault("false"),
  // Self-host deployment flag (enables keyless local/VPC auth and same-origin API)
  VITE_SELF_HOST_MODE: z
    .string()
    .transform((v) => v === "true" || v === "1")
    .optional()
    .prefault("false"),
  VITE_DESKTOP_MODE: z
    .string()
    .transform((v) => v === "true" || v === "1")
    .optional()
    .prefault("false"),
  VITE_LOCAL_EMAIL_LOGIN: z
    .string()
    .optional()
    .transform((value) => value === "true"),
  VITE_LOCAL_AUTO_LOGIN: z
    .string()
    .optional()
    .transform((value) => value === "true"),
  // Community join URLs
  VITE_DISCORD_URL: z.string().url().optional().default("https://discord.gg/wtGHrbnwUF"),
  VITE_DISCORD_LOGIN_ENABLED: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .enum(["true", "false"])
      .prefault("true")
      .transform((v) => v === "true"),
  ),
  VITE_GOOGLE_CLIENT_ID: z.string().optional().default(""),
  VITE_GA_MEASUREMENT_ID: z.string().optional().default(""),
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
  const viteEnv = import.meta.env ?? {};
  const result = envSchema.safeParse({
    ...viteEnv,
    // Keep the existing client property; production no longer reads this environment variable.
    VITE_API_URL: resolveRuntimeApiUrl(
      viteEnv.PROD === true,
      typeof window === "undefined" ? undefined : window.location.origin,
      viteEnv.VITE_API_URL,
      viteEnv.VITE_SELF_HOST_MODE === "true" || viteEnv.VITE_SELF_HOST_MODE === "1",
    ),
  });

  if (!result.success) {
    console.error("❌ Invalid environment variables:");
    console.error(result.error.flatten().fieldErrors);
    throw new Error("Invalid environment variables");
  }

  return result.data;
}

export const env = validateEnv();
