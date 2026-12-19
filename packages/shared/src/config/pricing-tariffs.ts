import { z } from "zod";
import type { ImageQuality, VideoResolution } from "../schemas/ai-image";
import {
  aspectRatioSchema,
  imageQualitySchema,
  imageSizeSchema,
  videoResolutionSchema,
} from "../schemas/ai-image";
import { BERRYON_USAGE_MARKUP_RATE } from "./pricing";
import { PRICING_PROFILES, type PricingProfile, type PricingProfileId } from "./pricing-profiles";

export const PRICING_TARIFFS_CURRENT_KEY = "pricing-tariffs/current.json";
export const PRICING_TARIFFS_HISTORY_PREFIX = "pricing-tariffs/history/";
export const MICRO_USD_MIN = 1;
export const MICRO_USD_MAX = 500_000_000;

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
  })
  .strict();

export type PricingPromoWindow = z.infer<typeof pricingPromoWindowSchema>;
export type PricingProfileOverride = z.infer<typeof pricingProfileOverrideSchema>;
export type PricingTariffSnapshot = z.infer<typeof pricingTariffSnapshotSchema>;
export type QuoteRuntimeOptions = {
  tariffs?: PricingTariffSnapshot | null;
  nowMs?: number;
};

let activePricingTariffs: PricingTariffSnapshot | null = null;
let pricingTariffStoreVersion = 0;
const pricingTariffListeners = new Set<() => void>();

export function canonicalTariffJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value))
    return `[${value.map((entry) => canonicalTariffJson(entry)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  return `{${entries
    .map(([key, entry]) => `${JSON.stringify(key)}:${canonicalTariffJson(entry)}`)
    .join(",")}}`;
}

export function getActivePricingTariffs(): PricingTariffSnapshot | null {
  return activePricingTariffs;
}

export function setActivePricingTariffs(snapshot: PricingTariffSnapshot | null): void {
  if (canonicalTariffJson(snapshot) === canonicalTariffJson(activePricingTariffs)) return;
  activePricingTariffs = snapshot;
  pricingTariffStoreVersion += 1;
  for (const listener of [...pricingTariffListeners]) listener();
}

export function subscribePricingTariffs(listener: () => void): () => void {
  pricingTariffListeners.add(listener);
  return () => {
    pricingTariffListeners.delete(listener);
  };
}

export function getPricingTariffStoreVersion(): number {
  return pricingTariffStoreVersion;
}

export function isPricingPromoActive(
  promo: PricingPromoWindow | undefined,
  nowMs = Date.now(),
): boolean {
  if (!promo) return false;
  if (promo.startsAt && nowMs < Date.parse(promo.startsAt)) return false;
  return nowMs < Date.parse(promo.endsAt);
}

export function resolveEffectiveMarkupRate(
  profileId?: PricingProfileId,
  tariffs?: PricingTariffSnapshot | null,
): number {
  const profileRate = profileId ? tariffs?.profiles[profileId]?.markupRate : undefined;
  return profileRate ?? tariffs?.markupRate ?? BERRYON_USAGE_MARKUP_RATE;
}

export function resolveEffectivePromoMultiplier(
  profileId: PricingProfileId,
  tariffs?: PricingTariffSnapshot | null,
  nowMs = Date.now(),
): number {
  const promo = tariffs?.profiles[profileId]?.promo;
  return isPricingPromoActive(promo, nowMs) ? promo!.multiplier : 1;
}

export function resolveEffectivePricingScalars(
  profileId: PricingProfileId,
  tariffs?: PricingTariffSnapshot | null,
): Pick<PricingProfile, "baseMicroUsd" | "referenceImageMicroUsd" | "freeReferenceImages"> {
  const base = PRICING_PROFILES[profileId];
  const override = tariffs?.profiles[profileId];
  return {
    baseMicroUsd: override?.perSecondMicroUsd ?? override?.baseMicroUsd ?? base.baseMicroUsd,
    referenceImageMicroUsd: override?.referenceImageMicroUsd ?? base.referenceImageMicroUsd,
    freeReferenceImages: override?.freeReferenceImages ?? base.freeReferenceImages,
  };
}

function perSecondDurationPrices(
  durations: Iterable<string | number>,
  perSecondMicroUsd: number,
): Record<number, number> {
  return Object.fromEntries(
    [...durations].map((duration) => [Number(duration), perSecondMicroUsd * Number(duration)]),
  );
}

function rebuildResolutionDurationMatrix(
  base: Partial<Record<VideoResolution, Record<number, number>>>,
  overrides: Partial<Record<VideoResolution, number>>,
): Partial<Record<VideoResolution, Record<number, number>>> {
  const allDurations = new Set(
    Object.values(base).flatMap((durations) => Object.keys(durations ?? {}).map(Number)),
  );
  const rebuilt: Partial<Record<VideoResolution, Record<number, number>>> = {};
  for (const resolution of Object.keys(base) as VideoResolution[]) {
    const durations = base[resolution];
    if (!durations) continue;
    const rate = overrides[resolution];
    const keys = Object.keys(durations).length > 0 ? Object.keys(durations) : [...allDurations];
    rebuilt[resolution] =
      rate === undefined ? { ...durations } : perSecondDurationPrices(keys, rate);
  }
  return rebuilt;
}

export function resolveEffectivePricingProfile(
  profileId: PricingProfileId,
  tariffs?: PricingTariffSnapshot | null,
): PricingProfile {
  const base = PRICING_PROFILES[profileId];
  const override = tariffs?.profiles[profileId];
  if (!override) return base;

  const scalars = resolveEffectivePricingScalars(profileId, tariffs);
  const resolved: PricingProfile = { ...base, baseMicroUsd: scalars.baseMicroUsd };
  if (scalars.referenceImageMicroUsd !== undefined) {
    resolved.referenceImageMicroUsd = scalars.referenceImageMicroUsd;
  }
  if (scalars.freeReferenceImages !== undefined) {
    resolved.freeReferenceImages = scalars.freeReferenceImages;
  }
  if (override.sizeMicroUsdMatrix) {
    resolved.sizeMicroUsdMatrix = {
      ...base.sizeMicroUsdMatrix,
      ...override.sizeMicroUsdMatrix,
    };
  }
  if (override.perSecondMicroUsd !== undefined && base.durationMicroUsdMatrix) {
    resolved.durationMicroUsdMatrix = perSecondDurationPrices(
      Object.keys(base.durationMicroUsdMatrix),
      override.perSecondMicroUsd,
    );
  }
  if (override.resolutionPerSecondMicroUsd && base.resolutionDurationMicroUsdMatrix) {
    resolved.resolutionDurationMicroUsdMatrix = rebuildResolutionDurationMatrix(
      base.resolutionDurationMicroUsdMatrix,
      override.resolutionPerSecondMicroUsd,
    );
  }
  if (override.editQualityMicroUsd) {
    resolved.editQualityMicroUsd = {
      ...base.editQualityMicroUsd,
      ...override.editQualityMicroUsd,
    };
  }
  if (override.qualityAspectMatrix) {
    const merged: NonNullable<PricingProfile["qualityAspectMatrix"]> = {};
    for (const [quality, row] of Object.entries(base.qualityAspectMatrix ?? {})) {
      if (row) merged[quality as ImageQuality] = { ...row };
    }
    for (const [quality, row] of Object.entries(override.qualityAspectMatrix)) {
      if (row) merged[quality as ImageQuality] = { ...merged[quality as ImageQuality], ...row };
    }
    resolved.qualityAspectMatrix = merged;
  }
  if (override.sizeQualityBuckets) {
    resolved.sizeQualityMatrix = {
      ...base.sizeQualityMatrix,
      buckets: structuredClone(override.sizeQualityBuckets),
    };
  }
  if (override.longImageUsd) {
    resolved.longImageUsd = structuredClone(override.longImageUsd);
  }
  return resolved;
}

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

export function isGenerationModelPaused(
  target: { modelId?: string; provider?: string; providerModel?: string },
  tariffs?: PricingTariffSnapshot | null,
): boolean {
  const snapshot = tariffs === undefined ? getActivePricingTariffs() : tariffs;
  const pausedModels = snapshot?.pausedModels;
  if (!pausedModels?.length) return false;
  const candidates = new Set<string>();
  if (target.modelId) candidates.add(target.modelId);
  if (target.providerModel) candidates.add(target.providerModel);
  if (target.provider) {
    candidates.add(`${target.provider}/*`);
    if (target.providerModel) candidates.add(`${target.provider}/${target.providerModel}`);
  }
  return pausedModels.some((entry) => candidates.has(entry));
}
