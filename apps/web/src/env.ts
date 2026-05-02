import { z } from "zod";

const envSchema = z.object({
  VITE_API_URL: z.string().url().default("http://localhost:3060"),
  // Development mock session (set to "true" to enable)
  VITE_DEV_MOCK_SESSION: z
    .string()
    .transform((v) => v === "true" || v === "1")
    .optional()
    .default("false"),
  // Beta mode: enables invite code gate and disables payment
  VITE_BETA_MODE: z
    .string()
    .transform((v) => v === "true" || v === "1")
    .optional()
    .default("false"),
  // Community join URLs
  VITE_DISCORD_URL: z.string().url().optional().default("https://discord.gg/wtGHrbnwUF"),
  VITE_TURNSTILE_SITE_KEY: z.string().optional().default(""),
});

export type ClientEnv = z.infer<typeof envSchema>;

/**
 * Validates and returns environment variables for the frontend
 * Vite exposes env vars through import.meta.env
 */
function validateEnv(): ClientEnv {
  const result = envSchema.safeParse(import.meta.env);

  if (!result.success) {
    console.error("❌ Invalid environment variables:");
    console.error(result.error.flatten().fieldErrors);
    throw new Error("Invalid environment variables");
  }

  return result.data;
}

export const env = validateEnv();
