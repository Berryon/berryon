import { z } from "zod";

const originSchema = z
  .string()
  .trim()
  .regex(/^https?:\/\/[^/?#\\\s]+\/?$/i, "Expected an HTTP(S) origin without a path")
  .url()
  .transform((value) => new URL(value))
  .refine(
    (url) => !url.username && !url.password && !url.hostname.includes("*"),
    "Origins cannot contain credentials or wildcards",
  )
  .transform((url) => url.origin);

// Unset preserves legacy configuration; an explicitly empty/invalid list fails startup.
export const allowedOriginsEnv = z
  .string()
  .transform((value) => value.split(","))
  .pipe(z.array(originSchema).min(1))
  .transform((origins) => [...new Set(origins)])
  .optional();

export function getAllowedOrigins(config: {
  ALLOWED_ORIGINS?: string[];
  FRONTEND_URL: string;
  MARKETING_URL?: string;
}): string[] {
  return (
    config.ALLOWED_ORIGINS ?? [
      config.FRONTEND_URL,
      ...(config.MARKETING_URL ? [config.MARKETING_URL] : []),
    ]
  );
}
