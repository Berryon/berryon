import fc from "fast-check";
import { beforeEach, describe, expect, it } from "vitest";
import {
  quoteFixedOperationMicroUsd,
  quoteImageMicroUsd,
  quoteVideoMicroUsd,
  settleLayerizeFromReservation,
} from "../lib/quote";
import {
  type AIModel,
  type AspectRatio,
  aspectRatioSchema,
  type ImageQuality,
  type ImageSize,
  imageQualitySchema,
  imageSizeSchema,
  type VideoModel,
  type VideoResolution,
  videoResolutionSchema,
} from "../schemas/ai-image";
import { IMAGE_MODEL_PRICING_MAP, VIDEO_MODEL_PRICING_MAP } from "./model-pricing-map";
import { IMAGE_MODEL_REGISTRY } from "./model-registry";
import { applyUsageMarkupMicroUsd, BERRYON_USAGE_MARKUP_RATE } from "./pricing";
import { PRICING_PROFILES, type PricingProfileId } from "./pricing-profiles";
import {
  isPricingPromoActive,
  type PricingProfileOverride,
  type PricingTariffSnapshot,
  resolveEffectiveMarkupRate,
  resolveEffectivePricingProfile,
  resolveEffectivePromoMultiplier,
  setActivePricingTariffs,
} from "./pricing-tariffs";

const NOW_MS = Date.parse("2026-12-18T12:00:00.000Z");

const profileIds = Object.keys(PRICING_PROFILES) as PricingProfileId[];
const profileIdArb = fc.constantFrom(...profileIds);

function partialRecordArb<K extends string, V>(
  keys: readonly K[],
  value: fc.Arbitrary<V>,
): fc.Arbitrary<Partial<Record<K, V>>> {
  return fc
    .array(fc.tuple(fc.constantFrom(...keys), value), { maxLength: keys.length })
    .map((entries) => Object.fromEntries(entries) as Partial<Record<K, V>>);
}

const imageSizes = imageSizeSchema.options as readonly ImageSize[];
const qualities = imageQualitySchema.options as readonly ImageQuality[];
const aspects = aspectRatioSchema.options as readonly AspectRatio[];
const resolutions = videoResolutionSchema.options as readonly VideoResolution[];

const microUsd = fc.integer({ min: 1, max: 10_000_000 });
const nonNegativeMicroUsd = fc.integer({ min: 0, max: 10_000_000 });
const usd = fc.double({ min: 0.0001, max: 500, noNaN: true });
const sizePairArb = fc.record({ "1K": usd, "2K": usd });

const longImageArb = fc.record({
  referenceUsd: usd,
  ecommerce: fc.record({
    short: sizePairArb,
    medium: sizePairArb,
    long: sizePairArb,
  }),
  webpage: sizePairArb,
});

const overrideArb = fc.record({
  markupRate: fc.option(fc.double({ min: 0, max: 2, noNaN: true }), { nil: undefined }),
  baseMicroUsd: fc.option(microUsd, { nil: undefined }),
  referenceImageMicroUsd: fc.option(nonNegativeMicroUsd, { nil: undefined }),
  freeReferenceImages: fc.option(fc.integer({ min: 0, max: 32 }), { nil: undefined }),
  sizeMicroUsdMatrix: fc.option(partialRecordArb(imageSizes, microUsd), { nil: undefined }),
  perSecondMicroUsd: fc.option(microUsd, { nil: undefined }),
  resolutionPerSecondMicroUsd: fc.option(partialRecordArb(resolutions, microUsd), {
    nil: undefined,
  }),
  inputResolutionPerSecondMicroUsd: fc.option(
    partialRecordArb(["480p", "720p", "1080p"] as const, microUsd),
    { nil: undefined },
  ),
  editQualityMicroUsd: fc.option(partialRecordArb(qualities, microUsd), { nil: undefined }),
  qualityAspectMatrix: fc.option(partialRecordArb(qualities, partialRecordArb(aspects, microUsd)), {
    nil: undefined,
  }),
  sizeQualityBuckets: fc.option(
    fc.array(
      fc.record({
        maxPixels: fc.integer({ min: 1, max: 10_000_000 }),
        microUsd: fc.record({ low: microUsd, medium: microUsd, high: microUsd }),
      }),
      { minLength: 1, maxLength: 3 },
    ),
    { nil: undefined },
  ),
  longImageUsd: fc.option(longImageArb, { nil: undefined }),
});

const snapshotsArb = fc
  .record({ profileId: profileIdArb, override: overrideArb })
  .map(({ profileId, override }) => ({
    profileId,
    snapshot: {
      schemaVersion: 1,
      revision: "property",
      updatedAt: "2026-12-18T00:00:00.000Z",
      profiles: { [profileId]: override as PricingProfileOverride },
    } as PricingTariffSnapshot,
  }));

const imageModels = Object.keys(IMAGE_MODEL_PRICING_MAP) as AIModel[];
const videoModels = Object.keys(VIDEO_MODEL_PRICING_MAP) as VideoModel[];

const imageRequestArb = fc.constantFrom(...imageModels).chain((modelId) =>
  fc.record({
    modelId: fc.constant(modelId),
    imageSize: fc.option(fc.constantFrom(...imageSizes), { nil: undefined }),
    quality: fc.option(fc.constantFrom(...qualities), { nil: undefined }),
    aspectRatio: fc.option(fc.constantFrom(...aspects), { nil: undefined }),
    width: fc.option(fc.integer({ min: 64, max: 8192 }), { nil: undefined }),
    height: fc.option(fc.integer({ min: 64, max: 8192 }), { nil: undefined }),
    referenceImageCount: fc.option(
      fc.integer({ min: 0, max: IMAGE_MODEL_REGISTRY[modelId].maxReferenceImages ?? 16 }),
      { nil: undefined },
    ),
  }),
);

const videoRequestArb = fc.record({
  modelId: fc.constantFrom(...videoModels),
  resolution: fc.option(fc.constantFrom(...resolutions), { nil: undefined }),
  duration: fc.option(fc.integer({ min: 1, max: 20 }), { nil: undefined }),
});

const emptySnapshot: PricingTariffSnapshot = {
  schemaVersion: 1,
  revision: "empty",
  updatedAt: "2026-12-18T12:00:00.000Z",
  profiles: {},
};

beforeEach(() => {
  setActivePricingTariffs(null);
});

describe("pricing tariff properties", () => {
  it("resolves overrides without mutating compiled profiles", () => {
    const baseline = JSON.stringify(PRICING_PROFILES);
    fc.assert(
      fc.property(snapshotsArb, ({ profileId, snapshot }) => {
        const resolved = resolveEffectivePricingProfile(profileId, snapshot);
        expect(resolved.id).toBe(profileId);
        expect(resolved).not.toBe(PRICING_PROFILES[profileId]);
        expect(JSON.stringify(PRICING_PROFILES)).toBe(baseline);
      }),
      { numRuns: 250 },
    );
  });

  it("keeps promo windows half-open [startsAt, endsAt)", () => {
    const multiplierArb = fc.integer({ min: 5, max: 200 }).map((value) => value / 100);
    const startMsArb = fc.integer({ min: 1_700_000_000_000, max: 1_800_000_000_000 });
    const durationMsArb = fc.integer({ min: 1, max: 10_000_000_000 });
    fc.assert(
      fc.property(multiplierArb, startMsArb, durationMsArb, (multiplier, start, duration) => {
        const startsAt = new Date(start).toISOString();
        const endsAt = new Date(start + duration).toISOString();
        const promo = { multiplier, startsAt, endsAt };
        expect(isPricingPromoActive(promo, start - 1)).toBe(false);
        expect(isPricingPromoActive(promo, start)).toBe(true);
        expect(isPricingPromoActive(promo, start + duration - 1)).toBe(true);
        expect(isPricingPromoActive(promo, start + duration)).toBe(false);
        expect(isPricingPromoActive({ multiplier, endsAt }, start + duration - 1)).toBe(true);
        expect(isPricingPromoActive({ multiplier, endsAt }, start + duration)).toBe(false);
        const tariffs: PricingTariffSnapshot = {
          schemaVersion: 1,
          revision: "promo",
          updatedAt: "2026-12-18T00:00:00.000Z",
          profiles: { "image-basic": { promo } },
        };
        expect(resolveEffectivePromoMultiplier("image-basic", tariffs, start)).toBe(multiplier);
        expect(resolveEffectivePromoMultiplier("image-basic", tariffs, start + duration)).toBe(1);
      }),
      { numRuns: 250 },
    );
  });

  it("keeps markup monotonic and resolves rate precedence", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 200 }),
        fc.integer({ min: 0, max: 200 }),
        fc.integer({ min: 0, max: 1_000_000_000 }),
        (left, right, supplierMicroUsd) => {
          const low = Math.min(left, right) / 100;
          const high = Math.max(left, right) / 100;
          expect(applyUsageMarkupMicroUsd(supplierMicroUsd, low)).toBeLessThanOrEqual(
            applyUsageMarkupMicroUsd(supplierMicroUsd, high),
          );
          const lowTariffs: PricingTariffSnapshot = {
            schemaVersion: 1,
            revision: "low",
            updatedAt: "2026-12-18T00:00:00.000Z",
            markupRate: low,
            profiles: {},
          };
          const highTariffs: PricingTariffSnapshot = {
            ...lowTariffs,
            revision: "high",
            markupRate: high,
          };
          expect(
            quoteFixedOperationMicroUsd("image-vectorize", {
              tariffs: lowTariffs,
              nowMs: NOW_MS,
            }).microUsd,
          ).toBeLessThanOrEqual(
            quoteFixedOperationMicroUsd("image-vectorize", {
              tariffs: highTariffs,
              nowMs: NOW_MS,
            }).microUsd,
          );
        },
      ),
      { numRuns: 250 },
    );
    fc.assert(
      fc.property(
        profileIdArb,
        fc.integer({ min: 0, max: 200 }),
        fc.integer({ min: 0, max: 200 }),
        fc.boolean(),
        (profileId, snapshotRate, profileRate, hasProfileOverride) => {
          const snapshotMarkupRate = snapshotRate / 100;
          const profileMarkupRate = profileRate / 100;
          const tariffs: PricingTariffSnapshot = {
            schemaVersion: 1,
            revision: "markup",
            updatedAt: "2026-12-18T00:00:00.000Z",
            markupRate: snapshotMarkupRate,
            profiles: hasProfileOverride ? { [profileId]: { markupRate: profileMarkupRate } } : {},
          };
          expect(resolveEffectiveMarkupRate(profileId, tariffs)).toBe(
            hasProfileOverride ? profileMarkupRate : snapshotMarkupRate,
          );
        },
      ),
      { numRuns: 250 },
    );
  });

  it("keeps null and empty tariffs identical to the compiled baseline", () => {
    fc.assert(
      fc.property(imageRequestArb, (request) => {
        const baseline = quoteImageMicroUsd(request);
        expect(quoteImageMicroUsd(request, { tariffs: null, nowMs: NOW_MS })).toEqual(baseline);
        expect(quoteImageMicroUsd(request, { tariffs: emptySnapshot, nowMs: NOW_MS })).toEqual(
          baseline,
        );
      }),
      { numRuns: 250 },
    );
    fc.assert(
      fc.property(videoRequestArb, (request) => {
        const baseline = quoteVideoMicroUsd(request);
        expect(quoteVideoMicroUsd(request, { tariffs: null, nowMs: NOW_MS })).toEqual(baseline);
        expect(quoteVideoMicroUsd(request, { tariffs: emptySnapshot, nowMs: NOW_MS })).toEqual(
          baseline,
        );
      }),
      { numRuns: 250 },
    );
    fc.assert(
      fc.property(profileIdArb, (profileId) => {
        expect(resolveEffectivePricingProfile(profileId, null)).toBe(PRICING_PROFILES[profileId]);
        expect(resolveEffectivePricingProfile(profileId, emptySnapshot)).toBe(
          PRICING_PROFILES[profileId],
        );
        expect(resolveEffectiveMarkupRate(profileId, null)).toBe(BERRYON_USAGE_MARKUP_RATE);
        expect(resolveEffectiveMarkupRate(profileId, emptySnapshot)).toBe(
          BERRYON_USAGE_MARKUP_RATE,
        );
      }),
      { numRuns: 250 },
    );
  });
});

it("settles automatic layers against the original reservation regardless of current tariffs", () => {
  fc.assert(
    fc.property(microUsd, fc.integer({ min: 1, max: 20 }), (reserved, count) => {
      for (const [model, maximum] of [
        ["nano-banana-3", 7],
        ["seedream-5-pro", 17],
      ] as const) {
        const charged = settleLayerizeFromReservation(reserved, count, model);
        expect(charged).toBeLessThanOrEqual(reserved);
        expect(charged).toBe(Math.round((reserved * Math.min(count, maximum)) / maximum));
      }
    }),
  );
});

it("keeps supplier estimates unchanged across retail promotions", () => {
  fc.assert(
    fc.property(fc.integer({ min: 5, max: 100 }), (percent) => {
      const quote = quoteFixedOperationMicroUsd("image-vectorize", {
        tariffs: {
          schemaVersion: 1,
          revision: "sale",
          updatedAt: "2026-01-01T00:00:00Z",
          profiles: {
            "image-vectorize": {
              promo: { multiplier: percent / 100, endsAt: "2027-01-01T00:00:00Z" },
            },
          },
        },
        nowMs: NOW_MS,
      });
      expect(quote.supplierMicroUsd).toBe(10000);
      expect(quote.microUsd).toBe(120 * percent);
    }),
  );
});
