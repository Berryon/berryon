import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  quoteExpandMicroUsd,
  quoteFixedOperationMicroUsd,
  quoteImageMicroUsd,
  quoteLayerizeMicroUsd,
  quoteNanoBanana3DecomposeMicroUsd,
  quoteNanoBanana3InpaintMicroUsd,
  quoteNanoBanana3UpscaleMicroUsd,
  quoteUpscaleMicroUsd,
  quoteVideoEditMicroUsd,
  quoteVideoMicroUsd,
} from "../lib/quote";
import type { VideoModel, VideoResolution } from "../schemas/ai-image";
import { usdToMicroUsd } from "./billing";
import { VIDEO_MODEL_PRICING_MAP } from "./model-pricing-map";
import { applyUsageMarkupMicroUsd, BERRYON_USAGE_MARKUP_RATE } from "./pricing";
import { PRICING_PROFILES, type PricingProfileId } from "./pricing-profiles";
import {
  activePromoSignature,
  getActivePricingTariffs,
  getPricingTariffStoreVersion,
  isGenerationModelPaused,
  isPricingPromoActive,
  MICRO_USD_MAX,
  MICRO_USD_MIN,
  PRICING_TARIFFS_CURRENT_KEY,
  PRICING_TARIFFS_HISTORY_PREFIX,
  type PricingProfileOverride,
  type PricingTariffSnapshot,
  pricingProfileOverrideSchema,
  pricingPromoWindowSchema,
  pricingTariffSnapshotSchema,
  resolveEffectiveMarkupRate,
  resolveEffectivePricingProfile,
  resolveEffectivePromoMultiplier,
  setActivePricingTariffs,
  subscribePricingTariffs,
} from "./pricing-tariffs";

const NOW_ISO = "2026-12-18T12:00:00.000Z";
const NOW_MS = Date.parse(NOW_ISO);
const PROMO_END = "2026-12-20T00:00:00.000Z";
const PROMO_START = "2026-12-17T00:00:00.000Z";

function snapshot(
  overrides: Partial<Omit<PricingTariffSnapshot, "schemaVersion" | "revision" | "updatedAt">> = {},
  revision = "rev-1",
): PricingTariffSnapshot {
  return {
    schemaVersion: 1,
    revision,
    updatedAt: NOW_ISO,
    profiles: {},
    ...overrides,
  };
}

function activePromo(multiplier: number) {
  return { multiplier, startsAt: PROMO_START, endsAt: PROMO_END };
}

function quoteVideoTier(
  profileId: PricingProfileId,
  resolution: VideoResolution,
  duration: number,
  tariffs: PricingTariffSnapshot | null = null,
) {
  if (profileId === "video-edit-happy-horse")
    return quoteVideoEditMicroUsd({ resolution, duration }, { tariffs, nowMs: NOW_MS });
  const modelId = (Object.keys(VIDEO_MODEL_PRICING_MAP) as VideoModel[]).find(
    (id) => VIDEO_MODEL_PRICING_MAP[id]?.profileId === profileId,
  )!;
  return quoteVideoMicroUsd({ modelId, resolution, duration }, { tariffs, nowMs: NOW_MS });
}

beforeEach(() => {
  setActivePricingTariffs(null);
});

afterEach(() => {
  setActivePricingTariffs(null);
});

describe("pricing tariff schemas", () => {
  it("exposes storage keys and micro-USD bounds", () => {
    expect(PRICING_TARIFFS_CURRENT_KEY).toBe("pricing-tariffs/current.json");
    expect(PRICING_TARIFFS_HISTORY_PREFIX).toBe("pricing-tariffs/history/");
    expect(MICRO_USD_MIN).toBe(1);
    expect(MICRO_USD_MAX).toBe(500_000_000);
  });

  it("accepts a valid snapshot with all override kinds", () => {
    const parsed = pricingTariffSnapshotSchema.parse({
      schemaVersion: 1,
      revision: "2026-12-18.1",
      updatedAt: NOW_ISO,
      markupRate: 0.25,
      profiles: {
        "image-nano3": {
          markupRate: 0.3,
          baseMicroUsd: 33_600,
          referenceImageMicroUsd: 1_700,
          freeReferenceImages: 1,
          sizeMicroUsdMatrix: { "1K": 33_600, "2K": 50_400 },
          editQualityMicroUsd: { high: 120_000 },
          qualityAspectMatrix: { high: { "1:1": 120_000 } },
          sizeQualityBuckets: [
            {
              maxPixels: 1_048_576,
              microUsd: { low: 19_900, medium: 34_900, high: 119_900 },
            },
          ],
          longImageUsd: {
            referenceUsd: 0.0029,
            ecommerce: {
              short: { "1K": 0.2143, "2K": 0.2571 },
              medium: { "1K": 0.4286, "2K": 0.5 },
              long: { "1K": 0.7143, "2K": 0.7857 },
            },
            webpage: { "1K": 0.5, "2K": 0.5429 },
          },
          promo: activePromo(0.75),
        },
        "video-happywan": {
          baseMicroUsd: 200_000,
          perSecondMicroUsd: 200_000,
          resolutionPerSecondMicroUsd: { "720p": 100_000, "1080p": 200_000 },
          inputResolutionPerSecondMicroUsd: { "480p": 50_000, "720p": 100_000, "1080p": 200_000 },
        },
      },
      pausedModels: ["nano-banana-3", "fal/*"],
    });

    expect(parsed.profiles["image-nano3"]?.baseMicroUsd).toBe(33_600);
    expect(parsed.pausedModels).toEqual(["nano-banana-3", "fal/*"]);
  });

  it("defaults profiles to an empty record", () => {
    const parsed = pricingTariffSnapshotSchema.parse({
      schemaVersion: 1,
      revision: "rev-empty",
      updatedAt: NOW_ISO,
    });
    expect(parsed.profiles).toEqual({});
  });

  it("rejects invalid micro-USD, USD, and markup values", () => {
    for (const baseMicroUsd of [0, -1, 500_000_001, 1.5]) {
      expect(pricingProfileOverrideSchema.safeParse({ baseMicroUsd }).success).toBe(false);
    }
    expect(pricingProfileOverrideSchema.safeParse({ referenceImageMicroUsd: -1 }).success).toBe(
      false,
    );
    expect(pricingProfileOverrideSchema.safeParse({ referenceImageMicroUsd: 0 }).success).toBe(
      true,
    );
    expect(pricingProfileOverrideSchema.safeParse({ markupRate: -0.01 }).success).toBe(false);
    expect(pricingProfileOverrideSchema.safeParse({ markupRate: 2.01 }).success).toBe(false);
    expect(pricingProfileOverrideSchema.safeParse({ freeReferenceImages: 33 }).success).toBe(false);
    expect(
      pricingProfileOverrideSchema.safeParse({
        sizeMicroUsdMatrix: { "1K": 0 },
      }).success,
    ).toBe(false);
    expect(
      pricingProfileOverrideSchema.safeParse({
        longImageUsd: {
          referenceUsd: 0,
          ecommerce: {
            short: { "1K": 1, "2K": 1 },
            medium: { "1K": 1, "2K": 1 },
            long: { "1K": 1, "2K": 1 },
          },
          webpage: { "1K": 1, "2K": 1 },
        },
      }).success,
    ).toBe(false);
    expect(
      pricingProfileOverrideSchema.safeParse({
        longImageUsd: {
          referenceUsd: 501,
          ecommerce: {
            short: { "1K": 1, "2K": 1 },
            medium: { "1K": 1, "2K": 1 },
            long: { "1K": 1, "2K": 1 },
          },
          webpage: { "1K": 1, "2K": 1 },
        },
      }).success,
    ).toBe(false);
  });

  it("rejects unknown profile ids and unknown fields", () => {
    const result = pricingTariffSnapshotSchema.safeParse({
      schemaVersion: 1,
      revision: "rev-unknown",
      updatedAt: NOW_ISO,
      profiles: { "not-a-profile": {} },
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some((issue) => issue.message === "Unknown pricing profile id"),
      ).toBe(true);
    }
    expect(
      pricingProfileOverrideSchema.safeParse({ baseMicroUsd: 100_000, extra: true }).success,
    ).toBe(false);
    expect(
      pricingTariffSnapshotSchema.safeParse({
        schemaVersion: 1,
        revision: "rev-extra",
        updatedAt: NOW_ISO,
        extra: true,
      }).success,
    ).toBe(false);
    expect(
      pricingTariffSnapshotSchema.safeParse({
        schemaVersion: 2,
        revision: "rev-version",
        updatedAt: NOW_ISO,
      }).success,
    ).toBe(false);
  });

  it("requires a valid promo window with startsAt before endsAt", () => {
    expect(
      pricingPromoWindowSchema.safeParse({
        multiplier: 0.5,
        endsAt: PROMO_END,
      }).success,
    ).toBe(true);
    expect(
      pricingPromoWindowSchema.safeParse({
        multiplier: 0.05,
        startsAt: PROMO_START,
        endsAt: PROMO_END,
        label: " Holiday ",
      }).success,
    ).toBe(true);
    expect(
      pricingPromoWindowSchema.safeParse({
        multiplier: 0.04,
        endsAt: PROMO_END,
      }).success,
    ).toBe(false);
    expect(
      pricingPromoWindowSchema.safeParse({
        multiplier: 2.01,
        endsAt: PROMO_END,
      }).success,
    ).toBe(false);
    expect(
      pricingPromoWindowSchema.safeParse({
        multiplier: 0.5,
        startsAt: PROMO_END,
        endsAt: PROMO_END,
      }).success,
    ).toBe(false);
    expect(
      pricingPromoWindowSchema.safeParse({
        multiplier: 0.5,
        startsAt: PROMO_END,
        endsAt: PROMO_START,
      }).success,
    ).toBe(false);
    expect(
      pricingPromoWindowSchema.safeParse({
        multiplier: 0.5,
        startsAt: "2026-12-17T00:00:00",
        endsAt: PROMO_END,
      }).success,
    ).toBe(false);
  });
});

describe("pricing tariff store", () => {
  it("gets and sets the active snapshot and notifies listeners", () => {
    const listener = vi.fn();
    const unsubscribe = subscribePricingTariffs(listener);
    const initialVersion = getPricingTariffStoreVersion();
    expect(getActivePricingTariffs()).toBeNull();

    const first = snapshot({ markupRate: 0.15 }, "rev-1");
    setActivePricingTariffs(first);
    expect(getActivePricingTariffs()).toEqual(first);
    expect(getPricingTariffStoreVersion()).toBe(initialVersion + 1);
    expect(listener).toHaveBeenCalledTimes(1);

    const second = snapshot({ markupRate: 0.2 }, "rev-2");
    setActivePricingTariffs(second);
    expect(getActivePricingTariffs()).toEqual(second);
    expect(getPricingTariffStoreVersion()).toBe(initialVersion + 2);
    expect(listener).toHaveBeenCalledTimes(2);

    setActivePricingTariffs(null);
    expect(getActivePricingTariffs()).toBeNull();
    expect(getPricingTariffStoreVersion()).toBe(initialVersion + 3);
    expect(listener).toHaveBeenCalledTimes(3);

    unsubscribe();
    setActivePricingTariffs(first);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("dedups canonical-equal snapshots regardless of key order", () => {
    const profilesA: Record<string, PricingProfileOverride> = {
      "image-basic": { baseMicroUsd: 20_000 },
      "video-fast": { baseMicroUsd: 120_000 },
    };
    const profilesB: Record<string, PricingProfileOverride> = {
      "video-fast": { baseMicroUsd: 120_000 },
      "image-basic": { baseMicroUsd: 20_000 },
    };
    const listener = vi.fn();
    const unsubscribe = subscribePricingTariffs(listener);
    setActivePricingTariffs(snapshot({ profiles: profilesA }));
    const version = getPricingTariffStoreVersion();
    const calls = listener.mock.calls.length;

    setActivePricingTariffs(snapshot({ profiles: profilesB }));
    expect(getPricingTariffStoreVersion()).toBe(version);
    expect(listener).toHaveBeenCalledTimes(calls);

    setActivePricingTariffs(snapshot({ profiles: profilesB }, "rev-changed"));
    expect(getPricingTariffStoreVersion()).toBe(version + 1);
    expect(listener).toHaveBeenCalledTimes(calls + 1);

    unsubscribe();
  });
});

describe("promo windows", () => {
  it("treats promo windows as half-open [startsAt, endsAt)", () => {
    const promo = {
      multiplier: 0.5,
      startsAt: PROMO_START,
      endsAt: PROMO_END,
    };
    const start = Date.parse(PROMO_START);
    const end = Date.parse(PROMO_END);
    expect(isPricingPromoActive(undefined, NOW_MS)).toBe(false);
    expect(isPricingPromoActive(promo, start - 1)).toBe(false);
    expect(isPricingPromoActive(promo, start)).toBe(true);
    expect(isPricingPromoActive(promo, end - 1)).toBe(true);
    expect(isPricingPromoActive(promo, end)).toBe(false);
    expect(isPricingPromoActive({ multiplier: 0.5, endsAt: PROMO_END }, end - 1)).toBe(true);
    expect(isPricingPromoActive({ multiplier: 0.5, endsAt: PROMO_END }, end)).toBe(false);
  });

  it("resolves the effective promo multiplier from active profile promos", () => {
    const tariffs = snapshot({
      profiles: {
        "image-basic": { promo: activePromo(0.6) },
        "video-fast": {
          promo: { multiplier: 0.9, startsAt: PROMO_END, endsAt: "2026-12-21T00:00:00.000Z" },
        },
      },
    });
    expect(resolveEffectivePromoMultiplier("image-basic", tariffs, NOW_MS)).toBe(0.6);
    expect(resolveEffectivePromoMultiplier("video-fast", tariffs, NOW_MS)).toBe(1);
    expect(resolveEffectivePromoMultiplier("image-flat", tariffs, NOW_MS)).toBe(1);
    expect(resolveEffectivePromoMultiplier("image-basic", tariffs, Date.parse(PROMO_END))).toBe(1);
    expect(resolveEffectivePromoMultiplier("image-basic", null, NOW_MS)).toBe(1);
  });
});

describe("effective markup and profiles", () => {
  it("resolves markup with profile override over snapshot override over default", () => {
    expect(resolveEffectiveMarkupRate("image-basic", null)).toBe(BERRYON_USAGE_MARKUP_RATE);
    expect(resolveEffectiveMarkupRate(undefined, null)).toBe(BERRYON_USAGE_MARKUP_RATE);
    expect(resolveEffectiveMarkupRate("image-basic", snapshot({ markupRate: 0.35 }))).toBe(0.35);
    expect(
      resolveEffectiveMarkupRate(
        "image-basic",
        snapshot({
          markupRate: 0.35,
          profiles: { "image-basic": { markupRate: 0 } },
        }),
      ),
    ).toBe(0);
  });

  it("returns the compiled profile directly when no override applies", () => {
    expect(resolveEffectivePricingProfile("image-basic", null)).toBe(
      PRICING_PROFILES["image-basic"],
    );
    expect(resolveEffectivePricingProfile("image-basic", snapshot())).toBe(
      PRICING_PROFILES["image-basic"],
    );
  });

  it("applies scalar and merged image overrides without mutating compiled profiles", () => {
    const original = JSON.stringify(PRICING_PROFILES);
    const resolved = resolveEffectivePricingProfile(
      "image-nano3",
      snapshot({
        profiles: {
          "image-nano3": {
            baseMicroUsd: 40_000,
            referenceImageMicroUsd: 2_500,
            freeReferenceImages: 2,
            sizeMicroUsdMatrix: { "1K": 45_000, "8K": 400_000 },
            editQualityMicroUsd: { medium: 55_000 },
            qualityAspectMatrix: { high: { "1:1": 123_000 } },
          },
        },
      }),
    );
    expect(resolved.baseMicroUsd).toBe(40_000);
    expect(resolved.referenceImageMicroUsd).toBe(2_500);
    expect(resolved.freeReferenceImages).toBe(2);
    expect(resolved.sizeMicroUsdMatrix).toEqual({
      "1K": 45_000,
      "2K": PRICING_PROFILES["image-nano3"].sizeMicroUsdMatrix?.["2K"],
      "4K": PRICING_PROFILES["image-nano3"].sizeMicroUsdMatrix?.["4K"],
      "8K": 400_000,
    });
    expect(resolved.editQualityMicroUsd).toEqual({ medium: 55_000 });
    expect(resolved.qualityAspectMatrix).toEqual({ high: { "1:1": 123_000 } });
    expect(JSON.stringify(PRICING_PROFILES)).toBe(original);
  });

  it("merges quality and aspect matrices per quality", () => {
    const original = JSON.stringify(PRICING_PROFILES);
    const resolved = resolveEffectivePricingProfile(
      "image-ideogram",
      snapshot({
        profiles: {
          "image-ideogram": {
            editQualityMicroUsd: { medium: 55_000 },
            qualityAspectMatrix: {
              high: { "1:1": 123_000 },
              low: { "16:9": 31_000 },
            },
          },
        },
      }),
    );
    expect(resolved.editQualityMicroUsd).toEqual({
      high: PRICING_PROFILES["image-ideogram"].editQualityMicroUsd?.high,
      medium: 55_000,
    });
    expect(resolved.qualityAspectMatrix?.high?.["1:1"]).toBe(123_000);
    expect(resolved.qualityAspectMatrix?.high?.["16:9"]).toBe(
      PRICING_PROFILES["image-ideogram"].qualityAspectMatrix?.high?.["16:9"],
    );
    expect(resolved.qualityAspectMatrix?.medium).toEqual(
      PRICING_PROFILES["image-ideogram"].qualityAspectMatrix?.medium,
    );
    expect(resolved.qualityAspectMatrix?.low?.["16:9"]).toBe(31_000);
    expect(resolved.qualityAspectMatrix?.low?.["1:1"]).toBe(
      PRICING_PROFILES["image-ideogram"].qualityAspectMatrix?.low?.["1:1"],
    );
    expect(JSON.stringify(PRICING_PROFILES)).toBe(original);
  });

  it("rebuilds per-second duration keys and base micro-USD", () => {
    const original = JSON.stringify(PRICING_PROFILES);
    const resolved = resolveEffectivePricingProfile(
      "video-fast",
      snapshot({ profiles: { "video-fast": { perSecondMicroUsd: 18_000 } } }),
    );
    expect(resolved.baseMicroUsd).toBe(18_000);
    expect(resolved.durationMicroUsdMatrix).toEqual({
      4: 72_000,
      5: 90_000,
      6: 108_000,
      7: 126_000,
      8: 144_000,
    });
    expect(JSON.stringify(PRICING_PROFILES)).toBe(original);
  });

  it("rebuilds resolution duration matrices across duration keys", () => {
    const original = JSON.stringify(PRICING_PROFILES);
    const resolved = resolveEffectivePricingProfile(
      "video-seedance-2",
      snapshot({
        profiles: {
          "video-seedance-2": {
            resolutionPerSecondMicroUsd: { "720p": 50_000 },
          },
        },
      }),
    );
    expect(resolved.resolutionDurationMicroUsdMatrix?.["720p"]?.[4]).toBe(200_000);
    expect(resolved.resolutionDurationMicroUsdMatrix?.["720p"]?.[15]).toBe(750_000);
    expect(resolved.resolutionDurationMicroUsdMatrix?.["480p"]).toEqual(
      PRICING_PROFILES["video-seedance-2"].resolutionDurationMicroUsdMatrix?.["480p"],
    );
    expect(resolved.resolutionDurationMicroUsdMatrix?.["1080p"]).toEqual(
      PRICING_PROFILES["video-seedance-2"].resolutionDurationMicroUsdMatrix?.["1080p"],
    );
    const sparse = resolveEffectivePricingProfile(
      "video-seedance-2-fast",
      snapshot({
        profiles: {
          "video-seedance-2-fast": {
            resolutionPerSecondMicroUsd: { "1080p": 40_000 },
          },
        },
      }),
    );
    expect(sparse.resolutionDurationMicroUsdMatrix?.["1080p"]?.[4]).toBe(160_000);
    expect(sparse.resolutionDurationMicroUsdMatrix?.["1080p"]?.[15]).toBe(600_000);
    expect(JSON.stringify(PRICING_PROFILES)).toBe(original);
  });

  it("replaces size-quality buckets and long-image rates", () => {
    const original = JSON.stringify(PRICING_PROFILES);
    const gpt = resolveEffectivePricingProfile(
      "image-gpt25",
      snapshot({
        profiles: {
          "image-gpt25": {
            sizeQualityBuckets: [
              {
                maxPixels: 2_000_000,
                microUsd: { low: 10_000, medium: 20_000, high: 30_000 },
              },
            ],
          },
        },
      }),
    );
    expect(gpt.sizeQualityMatrix?.autoMaxPixels).toBe(
      PRICING_PROFILES["image-gpt25"].sizeQualityMatrix?.autoMaxPixels,
    );
    expect(gpt.sizeQualityMatrix?.buckets).toEqual([
      {
        maxPixels: 2_000_000,
        microUsd: { low: 10_000, medium: 20_000, high: 30_000 },
      },
    ]);
    const longImage = resolveEffectivePricingProfile(
      "image-kling-long",
      snapshot({
        profiles: {
          "image-kling-long": {
            longImageUsd: {
              referenceUsd: 0.01,
              ecommerce: {
                short: { "1K": 1.25, "2K": 1.5 },
                medium: { "1K": 2, "2K": 2.5 },
                long: { "1K": 3, "2K": 3.5 },
              },
              webpage: { "1K": 4, "2K": 4.5 },
            },
          },
        },
      }),
    );
    expect(longImage.longImageUsd?.referenceUsd).toBe(0.01);
    expect(longImage.longImageUsd?.ecommerce.short["1K"]).toBe(1.25);
    expect(longImage.longImageUsd?.webpage["2K"]).toBe(4.5);
    expect(JSON.stringify(PRICING_PROFILES)).toBe(original);
  });
});

describe("quote runtime overrides", () => {
  it("applies promo and markup overrides to fixed-operation and expand quotes", () => {
    const baselineFixed = quoteFixedOperationMicroUsd("image-vectorize", {
      tariffs: null,
      nowMs: NOW_MS,
    });
    expect(baselineFixed.supplierMicroUsd).toBe(10_000);
    const fixedTariffs = snapshot({
      markupRate: 0.5,
      profiles: {
        "image-vectorize": {
          markupRate: 1,
          promo: activePromo(0.5),
        },
      },
    });
    const fixed = quoteFixedOperationMicroUsd("image-vectorize", {
      tariffs: fixedTariffs,
      nowMs: NOW_MS,
    });
    expect(fixed.supplierMicroUsd).toBe(10_000);
    expect(fixed.microUsd).toBe(10_000);
    expect(fixed.breakdown.baseMicroUsd).toBe(10_000);

    const baselineExpand = quoteExpandMicroUsd(
      { targetWidth: 1024, targetHeight: 1024 },
      { tariffs: null, nowMs: NOW_MS },
    );
    expect(baselineExpand.supplierMicroUsd).toBe(30_000);
    const expandTariffs = snapshot({
      markupRate: 0,
      profiles: { "image-expand": { promo: activePromo(0.5) } },
    });
    const expand = quoteExpandMicroUsd(
      { targetWidth: 1024, targetHeight: 1024 },
      { tariffs: expandTariffs, nowMs: NOW_MS },
    );
    expect(expand.supplierMicroUsd).toBe(30_000);
    expect(expand.microUsd).toBe(15_000);
    expect(expand.breakdown.baseMicroUsd).toBe(30_000);
    expect(expand.breakdown.multiplier).toBe(1);
  });

  it("applies image matrix, reference, and markup overrides", () => {
    const tariffs = snapshot({
      markupRate: 0.25,
      profiles: {
        "image-nano3": {
          sizeMicroUsdMatrix: { "1K": 50_000 },
          referenceImageMicroUsd: 1_000,
          freeReferenceImages: 1,
        },
      },
    });
    const quote = quoteImageMicroUsd(
      {
        modelId: "nano-banana-3",
        imageSize: "1K",
        numberOfImages: 2,
        referenceImageCount: 2,
      },
      { tariffs, nowMs: NOW_MS },
    );
    expect(quote.supplierMicroUsd).toBe(102_000);
    expect(quote.microUsd).toBe(applyUsageMarkupMicroUsd(102_000, 0.25));
  });

  it("applies Kling long-image rate overrides", () => {
    const tariffs = snapshot({
      markupRate: 0,
      profiles: {
        "image-kling-long": {
          longImageUsd: {
            referenceUsd: 0.01,
            ecommerce: {
              short: { "1K": 1.25, "2K": 1.5 },
              medium: { "1K": 2, "2K": 2.5 },
              long: { "1K": 3, "2K": 3.5 },
            },
            webpage: { "1K": 4, "2K": 4.5 },
          },
        },
      },
    });
    const quote = quoteImageMicroUsd(
      {
        modelId: "kling-v4-long-image",
        imageSize: "1K",
        longImage: { skill: "ecommerce", length: "short" },
        referenceImageCount: 1,
      },
      { tariffs, nowMs: NOW_MS },
    );
    expect(quote.supplierMicroUsd).toBe(usdToMicroUsd(1.26));
    expect(quote.microUsd).toBe(quote.supplierMicroUsd);
  });

  it("applies resolution per-second and fallback overrides to video quotes", () => {
    const tariffs = snapshot({
      markupRate: 0,
      profiles: {
        "video-seedance-2": {
          resolutionPerSecondMicroUsd: { "720p": 75_000 },
        },
      },
    });
    const matrixQuote = quoteVideoMicroUsd(
      {
        modelId: "seedance-2.0",
        resolution: "720p",
        duration: 5,
      },
      { tariffs, nowMs: NOW_MS },
    );
    expect(matrixQuote.supplierMicroUsd).toBe(375_000);
    const fallbackQuote = quoteVideoMicroUsd(
      {
        modelId: "seedance-2.0",
        resolution: "720p",
        duration: 20,
      },
      { tariffs, nowMs: NOW_MS },
    );
    expect(fallbackQuote.supplierMicroUsd).toBe(1_500_000);
  });

  it("quotes every built-in resolution row from its table and linear off-table fallback", () => {
    const base = new Set<PricingProfileId>(["video-kling-45", "video-seedance-2-5-flash"]);
    for (const profile of Object.values(PRICING_PROFILES)) {
      for (const [resolution, row] of Object.entries(
        profile.resolutionDurationMicroUsdMatrix ?? {},
      ) as [VideoResolution, Record<number, number>][]) {
        const tiers = Object.entries(row);
        if (!tiers.length) continue;
        for (const [duration, expected] of tiers) {
          const quote = quoteVideoTier(profile.id, resolution, Number(duration));
          expect(quote.supplierMicroUsd).toBe(expected);
        }
        const [d0, p0] = tiers[0]!;
        const rate = base.has(profile.id) ? profile.baseMicroUsd : Number(p0) / Number(d0);
        const fallback = quoteVideoTier(profile.id, resolution, 100);
        expect(fallback.supplierMicroUsd).toBe(Math.round(rate * 100));
      }
    }
  });

  it("keeps partial overrides, aliases, edit fallback, and empty matrices consistent", () => {
    const seedance = PRICING_PROFILES["video-seedance-2"].resolutionDurationMicroUsdMatrix!;
    const happy = PRICING_PROFILES["video-happy-horse"].resolutionDurationMicroUsdMatrix!;
    const fast = PRICING_PROFILES["video-seedance-2-fast"].resolutionDurationMicroUsdMatrix!;
    const partial = snapshot({
      profiles: {
        "video-seedance-2": { resolutionPerSecondMicroUsd: { "720p": 75_000, "2k": 88_888 } },
        "video-happy-horse": { resolutionPerSecondMicroUsd: { "720p": 75_000 } },
        "video-edit-happy-horse": {
          resolutionPerSecondMicroUsd: { "720p": 75_000 },
          perSecondMicroUsd: 18_000,
        },
      },
    });
    const empty = snapshot({
      profiles: {
        "video-seedance-2": { perSecondMicroUsd: 12_345, resolutionPerSecondMicroUsd: {} },
        "video-fast": { perSecondMicroUsd: 12_345 },
      },
    });
    const cases = [
      ["video-seedance-2", "720p", 5, partial, 75_000 * 5],
      ["video-seedance-2", "2k", 20, partial, 88_888 * 20],
      ["video-seedance-2", "480p", 5, partial, seedance["480p"]![5]],
      ["video-happy-horse", "480p", 5, partial, happy["720p"]![5]],
      ["video-edit-happy-horse", "720p", 20, partial, 75_000 * 20],
      ["video-seedance-2-fast", "1080p", 5, null, fast["720p"]![5]],
      ["video-seedance-2", "720p", 5, empty, seedance["720p"]![5]],
      ["video-seedance-2", "720p", 20, empty, (seedance["720p"]![4]! / 4) * 20],
      ["video-fast", "720p", 20, empty, 12_345 * 20],
    ] as const;
    for (const [profileId, resolution, duration, tariffs, expected] of cases) {
      const quote = quoteVideoTier(profileId, resolution, duration, tariffs);
      expect(quote.supplierMicroUsd).toBe(expected);
    }
  });

  it("applies HappyWan input-per-second overrides", () => {
    const baseline = quoteVideoMicroUsd(
      {
        modelId: "happywan",
        resolution: "720p",
        duration: 5,
        referenceVideoSeconds: [3],
      },
      { tariffs: null, nowMs: NOW_MS },
    );
    expect(baseline.supplierMicroUsd).toBe(800_000);
    const tariffs = snapshot({
      markupRate: 0,
      profiles: {
        "video-happywan": {
          inputResolutionPerSecondMicroUsd: { "720p": 20_000 },
        },
      },
    });
    const quote = quoteVideoMicroUsd(
      {
        modelId: "happywan",
        resolution: "720p",
        duration: 5,
        referenceVideoSeconds: [3],
      },
      { tariffs, nowMs: NOW_MS },
    );
    expect(quote.supplierMicroUsd).toBe(560_000);
  });

  it("applies Layerize per-tier size matrix overrides with constant fallback", () => {
    const tariffs = snapshot({
      markupRate: 0,
      profiles: {
        "image-layerize": {
          sizeMicroUsdMatrix: { "1K": 40_000, "2K": 80_000 },
        },
      },
    });
    expect(
      quoteLayerizeMicroUsd({ layerCount: 2, mode: "quality" }, { tariffs, nowMs: NOW_MS })
        .supplierMicroUsd,
    ).toBe(160_000);
    expect(
      quoteLayerizeMicroUsd({ layerCount: 2, mode: "fast" }, { tariffs, nowMs: NOW_MS })
        .supplierMicroUsd,
    ).toBe(80_000);
    const partial = snapshot({
      profiles: { "image-layerize": { sizeMicroUsdMatrix: { "1K": 40_000 } } },
    });
    expect(
      quoteLayerizeMicroUsd({ layerCount: 1, mode: "quality" }, { tariffs: partial, nowMs: NOW_MS })
        .supplierMicroUsd,
    ).toBe(usdToMicroUsd(0.0675));
  });

  it("accepts explicit runtime options on all ten quote functions", () => {
    const profileIds: PricingProfileId[] = [
      "image-basic",
      "video-fast",
      "video-edit-happy-horse",
      "image-vectorize",
      "image-layerize",
      "image-expand",
      "image-upscale",
      "image-nano3",
    ];
    const profiles: Record<string, PricingProfileOverride> = {};
    for (const profileId of profileIds) {
      profiles[profileId] = { promo: activePromo(0.5) };
    }
    const tariffs = snapshot({ markupRate: 0, profiles });
    const options = { tariffs, nowMs: NOW_MS };
    const cases: Array<{
      baseline: number;
      quote: (opts: typeof options) => { supplierMicroUsd: number; microUsd: number };
    }> = [
      {
        baseline: quoteImageMicroUsd(
          { modelId: "nano-banana-2", imageSize: "1K" },
          { tariffs: null, nowMs: NOW_MS },
        ).supplierMicroUsd,
        quote: (opts) => quoteImageMicroUsd({ modelId: "nano-banana-2", imageSize: "1K" }, opts),
      },
      {
        baseline: quoteVideoMicroUsd(
          { modelId: "veo-3.1-fast-generate-preview", duration: 4, resolution: "720p" },
          { tariffs: null, nowMs: NOW_MS },
        ).supplierMicroUsd,
        quote: (opts) =>
          quoteVideoMicroUsd(
            { modelId: "veo-3.1-fast-generate-preview", duration: 4, resolution: "720p" },
            opts,
          ),
      },
      {
        baseline: quoteVideoEditMicroUsd(
          { duration: 5, resolution: "1080p" },
          { tariffs: null, nowMs: NOW_MS },
        ).supplierMicroUsd,
        quote: (opts) => quoteVideoEditMicroUsd({ duration: 5, resolution: "1080p" }, opts),
      },
      {
        baseline: quoteFixedOperationMicroUsd("image-vectorize", {
          tariffs: null,
          nowMs: NOW_MS,
        }).supplierMicroUsd,
        quote: (opts) => quoteFixedOperationMicroUsd("image-vectorize", opts),
      },
      {
        baseline: quoteLayerizeMicroUsd({ layerCount: 1 }, { tariffs: null, nowMs: NOW_MS })
          .supplierMicroUsd,
        quote: (opts) => quoteLayerizeMicroUsd({ layerCount: 1 }, opts),
      },
      {
        baseline: quoteExpandMicroUsd(
          { targetWidth: 1024, targetHeight: 1024 },
          { tariffs: null, nowMs: NOW_MS },
        ).supplierMicroUsd,
        quote: (opts) => quoteExpandMicroUsd({ targetWidth: 1024, targetHeight: 1024 }, opts),
      },
      {
        baseline: quoteUpscaleMicroUsd(
          { inputWidth: 1000, inputHeight: 1000, factor: "x2" },
          { tariffs: null, nowMs: NOW_MS },
        ).supplierMicroUsd,
        quote: (opts) =>
          quoteUpscaleMicroUsd({ inputWidth: 1000, inputHeight: 1000, factor: "x2" }, opts),
      },
      {
        baseline: quoteNanoBanana3InpaintMicroUsd(
          { inputWidth: 1024, inputHeight: 1024 },
          { tariffs: null, nowMs: NOW_MS },
        ).supplierMicroUsd,
        quote: (opts) =>
          quoteNanoBanana3InpaintMicroUsd({ inputWidth: 1024, inputHeight: 1024 }, opts),
      },
      {
        baseline: quoteNanoBanana3DecomposeMicroUsd(
          { layerCount: 1 },
          { tariffs: null, nowMs: NOW_MS },
        ).supplierMicroUsd,
        quote: (opts) => quoteNanoBanana3DecomposeMicroUsd({ layerCount: 1 }, opts),
      },
      {
        baseline: quoteNanoBanana3UpscaleMicroUsd(
          { targetResolution: "2K" },
          { tariffs: null, nowMs: NOW_MS },
        ).supplierMicroUsd,
        quote: (opts) => quoteNanoBanana3UpscaleMicroUsd({ targetResolution: "2K" }, opts),
      },
    ];
    for (const entry of cases) {
      const quote = entry.quote(options);
      expect(quote.supplierMicroUsd).toBe(entry.baseline);
      expect(quote.microUsd).toBe(Math.round(entry.baseline * 0.5));
    }
  });

  it("reads the active store when runtime options are omitted", () => {
    const active = snapshot({
      markupRate: 0.5,
      profiles: {
        "image-vectorize": {
          promo: {
            multiplier: 0.5,
            startsAt: "2020-01-01T00:00:00.000Z",
            endsAt: "2099-01-01T00:00:00.000Z",
          },
        },
      },
    });
    setActivePricingTariffs(active);
    const quote = quoteFixedOperationMicroUsd("image-vectorize");
    expect(quote.supplierMicroUsd).toBe(10_000);
    expect(quote.microUsd).toBe(7_500);
    const explicitNull = quoteFixedOperationMicroUsd("image-vectorize", { tariffs: null });
    expect(explicitNull.supplierMicroUsd).toBe(10_000);
    expect(explicitNull.microUsd).toBe(12_000);
  });
});

describe("paused models and promo signature", () => {
  it("matches paused models by model id, provider model, route, and provider wildcard", () => {
    const tariffs = snapshot({
      pausedModels: ["nano-banana-3", "flux-2-pro", "fal/seedream-5-pro", "apimart/*"],
    });
    expect(isGenerationModelPaused({ modelId: "nano-banana-3" }, tariffs)).toBe(true);
    expect(isGenerationModelPaused({ modelId: "other" }, tariffs)).toBe(false);
    expect(isGenerationModelPaused({ providerModel: "flux-2-pro" }, tariffs)).toBe(true);
    expect(isGenerationModelPaused({ provider: "fal", providerModel: "flux-2-pro" }, tariffs)).toBe(
      true,
    );
    expect(
      isGenerationModelPaused({ provider: "fal", providerModel: "seedream-5-pro" }, tariffs),
    ).toBe(true);
    expect(
      isGenerationModelPaused({ provider: "other", providerModel: "seedream-5-pro" }, tariffs),
    ).toBe(false);
    expect(
      isGenerationModelPaused({ provider: "apimart", providerModel: "anything" }, tariffs),
    ).toBe(true);
    expect(isGenerationModelPaused({ providerModel: "apimart/anything" }, tariffs)).toBe(false);
    expect(isGenerationModelPaused({ modelId: "nano-banana-3" }, null)).toBe(false);
    expect(isGenerationModelPaused({ modelId: "nano-banana-3" }, snapshot())).toBe(false);
  });

  it("reads the active store for paused models when tariffs are omitted", () => {
    setActivePricingTariffs(snapshot({ pausedModels: ["video-veo"] }));
    expect(isGenerationModelPaused({ modelId: "video-veo" })).toBe(true);
    expect(isGenerationModelPaused({ modelId: "video-veo" }, null)).toBe(false);
  });

  it("builds a deterministic sorted active promo signature", () => {
    const tariffsA = snapshot({
      profiles: {
        "video-fast": { promo: activePromo(0.8) },
        "image-basic": { promo: activePromo(0.5) },
        "image-flat": {
          promo: { multiplier: 0.2, endsAt: "2026-12-17T00:00:00.000Z" },
        },
        "image-nano3": {
          promo: { multiplier: 0.3, startsAt: PROMO_END, endsAt: "2026-12-21T00:00:00.000Z" },
        },
      },
    });
    const tariffsB = snapshot({
      profiles: {
        "image-nano3": tariffsA.profiles["image-nano3"]!,
        "image-flat": tariffsA.profiles["image-flat"]!,
        "image-basic": tariffsA.profiles["image-basic"]!,
        "video-fast": tariffsA.profiles["video-fast"]!,
      },
    });
    expect(activePromoSignature(tariffsA, NOW_MS)).toBe("image-basic:0.5,video-fast:0.8");
    expect(activePromoSignature(tariffsB, NOW_MS)).toBe(activePromoSignature(tariffsA, NOW_MS));
    expect(activePromoSignature(null, NOW_MS)).toBe("");
    expect(activePromoSignature(undefined, NOW_MS)).toBe("");
    expect(activePromoSignature(snapshot(), NOW_MS)).toBe("");
    expect(activePromoSignature(tariffsA, Date.parse(PROMO_END))).toBe("image-nano3:0.3");
    expect(activePromoSignature(tariffsA, Date.parse("2026-12-21T00:00:00.000Z"))).toBe("");
  });
});
