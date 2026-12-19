import { z } from "zod";
import {
  aspectRatioSchema,
  imageQualitySchema,
  imageSizeSchema,
  videoResolutionSchema,
} from "../schemas/ai-image";
import { catalogVideoModelSchema, MAX_CATALOG_VIDEO_MODELS } from "../schemas/video-model-catalog";
import {
  isPricingPromoActive,
  PRICING_PROFILES,
  resolveEffectiveMarkupRate,
  resolveEffectivePricingProfile,
  resolveEffectivePricingScalars,
  resolveEffectivePromoMultiplier,
} from "./pricing-profiles";
import {
  canonicalTariffJson,
  getActivePricingTariffs,
  getPricingTariffStoreVersion,
  isGenerationModelPaused,
  MICRO_USD_MAX,
  MICRO_USD_MIN,
  setActivePricingTariffs,
  subscribePricingTariffs,
} from "./pricing-tariff-store";

export type { PricingProfileId } from "./pricing-profiles";
export {
  canonicalTariffJson,
  getActivePricingTariffs,
  getPricingTariffStoreVersion,
  isGenerationModelPaused,
  isPricingPromoActive,
  MICRO_USD_MAX,
  MICRO_USD_MIN,
  resolveEffectiveMarkupRate,
  resolveEffectivePricingProfile,
  resolveEffectivePricingScalars,
  resolveEffectivePromoMultiplier,
  setActivePricingTariffs,
  subscribePricingTariffs,
};

export const PRICING_TARIFFS_CURRENT_KEY = "pricing-tariffs/current.json";
export const PRICING_TARIFFS_HISTORY_PREFIX = "pricing-tariffs/history/";

export const pricingPromoWindowSchema = z
  .object({
    multiplier: z.number().min(0.05).max(2),
    startsAt: z.string().datetime({ offset: true }).optional(),
    endsAt: z.string().datetime({ offset: true }),
    label: z.string().trim().min(1).max(120).optional(),
  })
  .refine((window) => !window.startsAt || Date.parse(window.startsAt) < Date.parse(window.endsAt), {
    message: "startsAt must be before endsAt",
  });

export const positiveMicroUsd = z.number().int().min(MICRO_USD_MIN).max(MICRO_USD_MAX);
export const nonNegativeMicroUsd = z.number().int().min(0).max(MICRO_USD_MAX);
export const positiveUsd = z.number().min(0.0001).max(500);

export const pricingSizeQualityBucketOverrideSchema = z.object({
  maxPixels: z.number().int().positive(),
  microUsd: z.object({
    low: positiveMicroUsd,
    medium: positiveMicroUsd,
    high: positiveMicroUsd,
  }),
});

const inputResolutionSchema = z.enum(["480p", "720p", "1080p"]);

export const pricingProfileOverrideSchema = z
  .object({
    markupRate: z.number().min(0).max(2).optional(),
    baseMicroUsd: positiveMicroUsd.optional(),
    referenceImageMicroUsd: nonNegativeMicroUsd.optional(),
    freeReferenceImages: z.number().int().min(0).max(32).optional(),
    sizeMicroUsdMatrix: z.partialRecord(imageSizeSchema, positiveMicroUsd).optional(),
    perSecondMicroUsd: positiveMicroUsd.optional(),
    resolutionPerSecondMicroUsd: z
      .partialRecord(videoResolutionSchema, positiveMicroUsd)
      .optional(),
    inputResolutionPerSecondMicroUsd: z
      .partialRecord(inputResolutionSchema, positiveMicroUsd)
      .optional(),
    editQualityMicroUsd: z.partialRecord(imageQualitySchema, positiveMicroUsd).optional(),
    qualityAspectMatrix: z
      .partialRecord(imageQualitySchema, z.partialRecord(aspectRatioSchema, positiveMicroUsd))
      .optional(),
    sizeQualityBuckets: z.array(pricingSizeQualityBucketOverrideSchema).min(1).optional(),
    longImageUsd: z
      .object({
        referenceUsd: positiveUsd,
        ecommerce: z.object({
          short: z.object({ "1K": positiveUsd, "2K": positiveUsd }),
          medium: z.object({ "1K": positiveUsd, "2K": positiveUsd }),
          long: z.object({ "1K": positiveUsd, "2K": positiveUsd }),
        }),
        webpage: z.object({ "1K": positiveUsd, "2K": positiveUsd }),
      })
      .optional(),
    promo: pricingPromoWindowSchema.optional(),
  })
  .strict();

export const pricingTariffSnapshotSchema = z
  .object({
    schemaVersion: z.literal(1),
    revision: z.string().trim().min(1).max(128),
    updatedAt: z.string().datetime({ offset: true }),
    markupRate: z.number().min(0).max(2).optional(),
    profiles: z
      .record(z.string(), pricingProfileOverrideSchema)
      .refine(
        (profiles) =>
          Object.keys(profiles).every((profileId) => Object.hasOwn(PRICING_PROFILES, profileId)),
        {
          message: "Unknown pricing profile id",
        },
      )
      .default({}),
    pausedModels: z.array(z.string().trim().min(1).max(160)).max(200).optional(),
    videoModels: z
      .array(catalogVideoModelSchema)
      .max(MAX_CATALOG_VIDEO_MODELS)
      .refine(
        (models) => {
          const ids = new Set(models.map((model) => model.id));
          const upstreams = new Set(models.map((model) => model.upstreamModel));
          return ids.size === models.length && upstreams.size === models.length;
        },
        { message: "Catalog video model IDs and upstream models must be unique" },
      )
      .optional(),
  })
  .strict();

export type PricingPromoWindow = z.infer<typeof pricingPromoWindowSchema>;
export type PricingProfileOverride = z.infer<typeof pricingProfileOverrideSchema>;
export type PricingTariffSnapshot = z.infer<typeof pricingTariffSnapshotSchema>;
export type QuoteRuntimeOptions = {
  tariffs?: PricingTariffSnapshot | null;
  nowMs?: number;
};

export function activePromoSignature(
  tariffs: PricingTariffSnapshot | null | undefined,
  nowMs = Date.now(),
): string {
  const profiles = tariffs?.profiles;
  if (!profiles) return "";
  return Object.keys(profiles)
    .sort()
    .filter((profileId) => isPricingPromoActive(profiles[profileId]?.promo, nowMs))
    .map((profileId) => `${profileId}:${profiles[profileId]?.promo?.multiplier}`)
    .join(",");
}
