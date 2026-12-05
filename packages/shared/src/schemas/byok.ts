import { z } from "zod";

export const BYOK_PROVIDER_IDS = [
  "apimart",
  "fal",
  "anthropic",
  "deepseek",
  "openai",
] as const;
export const byokProviderIdSchema = z.enum(BYOK_PROVIDER_IDS);
export type ByokProviderId = z.infer<typeof byokProviderIdSchema>;

const optionalTrimmedUrl = z
  .string()
  .trim()
  .refine(
    (value) => {
      if (!value) return true;
      try {
        const parsed = new URL(value);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Must be a valid http(s) URL" },
  )
  .optional();

/**
 * User-supplied provider keys for self-hosted BYOK execution.
 * Empty string clears a stored override; omitted fields stay unchanged.
 */
export const updateByokSettingsSchema = z.object({
  apimartApiKey: z.string().trim().max(512).optional(),
  apimartBaseUrl: optionalTrimmedUrl,
  falApiKey: z.string().trim().max(512).optional(),
  anthropicApiKey: z.string().trim().max(512).optional(),
  anthropicBaseUrl: optionalTrimmedUrl,
  anthropicModel: z.string().trim().max(128).optional(),
  deepseekApiKey: z.string().trim().max(512).optional(),
  deepseekBaseUrl: optionalTrimmedUrl,
  deepseekModel: z.string().trim().max(128).optional(),
  openaiApiKey: z.string().trim().max(512).optional(),
  openaiBaseUrl: optionalTrimmedUrl,
  openaiModel: z.string().trim().max(128).optional(),
});
export type UpdateByokSettingsInput = z.infer<typeof updateByokSettingsSchema>;

export const byokProviderStatusSchema = z.object({
  provider: byokProviderIdSchema,
  configuredByUser: z.boolean(),
  configuredByServer: z.boolean(),
  keyPreview: z.string().nullable(),
  baseUrl: z.string().nullable(),
  model: z.string().nullable(),
});
export type ByokProviderStatus = z.infer<typeof byokProviderStatusSchema>;

export const byokSettingsResponseSchema = z.object({
  selfHostMode: z.boolean(),
  byokEnabled: z.boolean(),
  storageMode: z.enum(["r2", "s3-compatible", "unconfigured"]),
  providers: z.array(byokProviderStatusSchema),
});
export type ByokSettingsResponse = z.infer<typeof byokSettingsResponseSchema>;
