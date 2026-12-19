import { describe, expect, it } from "vitest";
import type { PricingProfileOverride, PricingTariffSnapshot } from "../config/pricing-tariffs";
import { resolveEffectivePricingProfile } from "../config/pricing-tariffs";
import type { VideoModel, VideoResolution } from "../schemas/ai-image";
import { quoteVideoEditMicroUsd, quoteVideoMicroUsd } from "./quote";

const NOW_ISO = "2026-12-18T12:00:00.000Z";
const NOW_MS = Date.parse(NOW_ISO);
const PROMO_START = "2026-12-17T00:00:00.000Z";
const PROMO_END = "2026-12-20T00:00:00.000Z";

function snapshot(
  profiles: Record<string, PricingProfileOverride> = {},
  markupRate?: number,
): PricingTariffSnapshot {
  return {
    schemaVersion: 1,
    revision: "test",
    updatedAt: NOW_ISO,
    ...(markupRate === undefined ? {} : { markupRate }),
    profiles,
  };
}

type VideoRequest = {
  modelId: VideoModel;
  resolution?: VideoResolution;
  duration: number;
  referenceImageCount?: number;
  referenceVideoSeconds?: number[];
};

type VideoCase = VideoRequest & {
  supplierMicroUsd: number;
  microUsd?: number;
};

function videoQuote(video: VideoRequest, tariffs: PricingTariffSnapshot | null = null) {
  return quoteVideoMicroUsd(
    {
      modelId: video.modelId,
      ...(video.resolution === undefined ? {} : { resolution: video.resolution }),
      duration: video.duration,
      ...(video.referenceImageCount === undefined
        ? {}
        : { referenceImageCount: video.referenceImageCount }),
      ...(video.referenceVideoSeconds === undefined
        ? {}
        : { referenceVideoSeconds: video.referenceVideoSeconds }),
    },
    { tariffs, nowMs: NOW_MS },
  );
}

describe("video quotes with tariff overrides", () => {
  it("keeps list and nonstandard-duration prices for every video model", () => {
    const cases: VideoCase[] = [
      { modelId: "veo-3.1-fast-generate-preview", duration: 5, supplierMicroUsd: 500_000 },
      { modelId: "veo-3.1-fast-generate-preview", duration: 20, supplierMicroUsd: 2_000_000 },
      { modelId: "veo-3.1-generate-preview", duration: 5, supplierMicroUsd: 1_000_000 },
      { modelId: "veo-3.1-generate-preview", duration: 20, supplierMicroUsd: 4_000_000 },
      {
        modelId: "kling-v4.5-preview",
        duration: 5,
        supplierMicroUsd: 1_102_940,
        microUsd: 1_323_528,
      },
      {
        modelId: "kling-v4.5-preview",
        resolution: "480p",
        duration: 5,
        supplierMicroUsd: 294_120,
      },
      {
        modelId: "kling-v4.5-preview",
        resolution: "480p",
        duration: 46,
        supplierMicroUsd: 10_147_048,
        microUsd: 12_176_458,
      },
      { modelId: "kling-v3-pro", duration: 5, supplierMicroUsd: 560_000 },
      { modelId: "kling-v3-pro", duration: 20, supplierMicroUsd: 2_240_000 },
      { modelId: "seedance-v1.5-pro", duration: 5, supplierMicroUsd: 275_000 },
      { modelId: "seedance-v1.5-pro", duration: 20, supplierMicroUsd: 1_100_000 },
      { modelId: "seedance-2.0", resolution: "480p", duration: 5, supplierMicroUsd: 330_000 },
      { modelId: "seedance-2.0", resolution: "720p", duration: 5, supplierMicroUsd: 710_000 },
      { modelId: "seedance-2.0", resolution: "1080p", duration: 5, supplierMicroUsd: 1_772_000 },
      { modelId: "seedance-2.0", resolution: "720p", duration: 20, supplierMicroUsd: 2_840_000 },
      { modelId: "seedance-2.0", resolution: "768p", duration: 5, supplierMicroUsd: 710_000 },
      { modelId: "seedance-2.0", resolution: "2k", duration: 5, supplierMicroUsd: 1_772_000 },
      { modelId: "seedance-2.5", resolution: "480p", duration: 5, supplierMicroUsd: 600_500 },
      { modelId: "seedance-2.5", resolution: "720p", duration: 5, supplierMicroUsd: 1_350_000 },
      { modelId: "seedance-2.5", resolution: "1080p", duration: 30, supplierMicroUsd: 20_047_500 },
      { modelId: "seedance-2.5", resolution: "768p", duration: 5, supplierMicroUsd: 1_350_000 },
      { modelId: "seedance-2.5", resolution: "2k", duration: 5, supplierMicroUsd: 3_341_250 },
      { modelId: "seedance-2-5-flash", resolution: "480p", duration: 5, supplierMicroUsd: 315_600 },
      { modelId: "seedance-2-5-flash", resolution: "720p", duration: 5, supplierMicroUsd: 709_600 },
      {
        modelId: "seedance-2-5-flash",
        resolution: "720p",
        duration: 20,
        supplierMicroUsd: 2_838_400,
      },
      {
        modelId: "seedance-2-5-flash",
        resolution: "1080p",
        duration: 5,
        supplierMicroUsd: 709_600,
      },
      { modelId: "seedance-2.0-fast", resolution: "480p", duration: 5, supplierMicroUsd: 281_000 },
      { modelId: "seedance-2.0-fast", resolution: "720p", duration: 5, supplierMicroUsd: 605_000 },
      {
        modelId: "seedance-2.0-fast",
        resolution: "1080p",
        duration: 5,
        supplierMicroUsd: 605_000,
      },
      {
        modelId: "seedance-2.0-fast",
        resolution: "1080p",
        duration: 20,
        supplierMicroUsd: 2_420_000,
      },
      { modelId: "happy-horse", resolution: "480p", duration: 3, supplierMicroUsd: 487_500 },
      { modelId: "happy-horse", resolution: "720p", duration: 5, supplierMicroUsd: 812_500 },
      { modelId: "happy-horse", resolution: "2k", duration: 3, supplierMicroUsd: 862_500 },
      { modelId: "happy-horse", resolution: "1080p", duration: 16, supplierMicroUsd: 4_600_000 },
      { modelId: "minimax-h3", duration: 5, supplierMicroUsd: 650_000 },
      { modelId: "minimax-h3", resolution: "480p", duration: 5, supplierMicroUsd: 650_000 },
      { modelId: "minimax-h3", resolution: "720p", duration: 5, supplierMicroUsd: 650_000 },
      { modelId: "minimax-h3", resolution: "768p", duration: 5, supplierMicroUsd: 400_000 },
      { modelId: "minimax-h3", resolution: "1080p", duration: 5, supplierMicroUsd: 650_000 },
      { modelId: "minimax-h3", resolution: "2k", duration: 5, supplierMicroUsd: 650_000 },
      { modelId: "minimax-h3", resolution: "768p", duration: 20, supplierMicroUsd: 1_600_000 },
      { modelId: "grok-imagine-video-1.5", duration: 5, supplierMicroUsd: 475_000 },
      {
        modelId: "grok-imagine-video-1.5",
        resolution: "480p",
        duration: 5,
        supplierMicroUsd: 475_000,
      },
      {
        modelId: "grok-imagine-video-1.5",
        resolution: "720p",
        duration: 5,
        supplierMicroUsd: 831_250,
      },
      {
        modelId: "grok-imagine-video-1.5",
        resolution: "1080p",
        duration: 5,
        supplierMicroUsd: 1_484_375,
      },
      {
        modelId: "grok-imagine-video-1.5",
        resolution: "768p",
        duration: 5,
        supplierMicroUsd: 831_250,
      },
      {
        modelId: "grok-imagine-video-1.5",
        resolution: "2k",
        duration: 5,
        supplierMicroUsd: 1_484_375,
      },
      {
        modelId: "grok-imagine-video-1.5",
        resolution: "768p",
        duration: 20,
        supplierMicroUsd: 3_325_000,
      },
      { modelId: "magi-2", resolution: "720p", duration: 5, supplierMicroUsd: 400_000 },
      { modelId: "magi-2", resolution: "720p", duration: 3, supplierMicroUsd: 240_000 },
      { modelId: "happywan", duration: 5, supplierMicroUsd: 1_000_000 },
      { modelId: "happywan", resolution: "480p", duration: 5, supplierMicroUsd: 250_000 },
      { modelId: "happywan", resolution: "720p", duration: 5, supplierMicroUsd: 500_000 },
      { modelId: "happywan", resolution: "768p", duration: 5, supplierMicroUsd: 500_000 },
      { modelId: "happywan", resolution: "2k", duration: 5, supplierMicroUsd: 1_000_000 },
      { modelId: "happywan", resolution: "1080p", duration: 46, supplierMicroUsd: 9_200_000 },
      { modelId: "happywan-prime", duration: 5, supplierMicroUsd: 1_400_000 },
      { modelId: "happywan-prime", resolution: "480p", duration: 5, supplierMicroUsd: 340_000 },
      { modelId: "happywan-prime", resolution: "720p", duration: 5, supplierMicroUsd: 700_000 },
      { modelId: "happywan-prime", resolution: "768p", duration: 5, supplierMicroUsd: 700_000 },
      { modelId: "happywan-prime", resolution: "2k", duration: 5, supplierMicroUsd: 1_400_000 },
      { modelId: "muse-video-2", duration: 5, supplierMicroUsd: 400_000, microUsd: 480_000 },
    ];

    for (const video of cases) {
      const quote = videoQuote(video);
      expect(quote.supplierMicroUsd, JSON.stringify(video)).toBe(video.supplierMicroUsd);
      if (video.microUsd !== undefined) expect(quote.microUsd).toBe(video.microUsd);
    }
  });

  it("uses partial resolution overrides and keeps built-in tables and fallbacks", () => {
    const tariffs = snapshot({
      "video-seedance-2": {
        resolutionPerSecondMicroUsd: { "720p": 75_000, "2k": 88_888 },
      },
      "video-happy-horse": {
        resolutionPerSecondMicroUsd: { "720p": 75_000, "2k": 88_888 },
      },
    });

    const cases: VideoCase[] = [
      { modelId: "seedance-2.0", resolution: "720p", duration: 5, supplierMicroUsd: 375_000 },
      { modelId: "seedance-2.0", resolution: "720p", duration: 20, supplierMicroUsd: 1_500_000 },
      { modelId: "seedance-2.0", resolution: "480p", duration: 5, supplierMicroUsd: 330_000 },
      { modelId: "seedance-2.0", resolution: "1080p", duration: 5, supplierMicroUsd: 1_772_000 },
      { modelId: "seedance-2.0", resolution: "480p", duration: 20, supplierMicroUsd: 1_320_000 },
      { modelId: "seedance-2.0", resolution: "2k", duration: 5, supplierMicroUsd: 444_440 },
      { modelId: "seedance-2.0", resolution: "2k", duration: 20, supplierMicroUsd: 1_777_760 },
      { modelId: "happy-horse", resolution: "720p", duration: 5, supplierMicroUsd: 375_000 },
      { modelId: "happy-horse", resolution: "2k", duration: 5, supplierMicroUsd: 444_440 },
      { modelId: "happy-horse", resolution: "2k", duration: 20, supplierMicroUsd: 1_777_760 },
      { modelId: "happy-horse", resolution: "480p", duration: 5, supplierMicroUsd: 812_500 },
      { modelId: "happy-horse", resolution: "1080p", duration: 20, supplierMicroUsd: 5_750_000 },
    ];
    for (const video of cases) {
      expect(videoQuote(video, tariffs).supplierMicroUsd, JSON.stringify(video)).toBe(
        video.supplierMicroUsd,
      );
    }

    const seedance = resolveEffectivePricingProfile("video-seedance-2", tariffs);
    expect(seedance.resolutionDurationMicroUsdMatrix?.["720p"]?.[5]).toBe(375_000);
    expect(seedance.resolutionDurationMicroUsdMatrix?.["2k"]).toBeUndefined();
    const happyHorse = resolveEffectivePricingProfile("video-happy-horse", tariffs);
    expect(happyHorse.resolutionDurationMicroUsdMatrix?.["720p"]?.[5]).toBe(375_000);
    expect(happyHorse.resolutionDurationMicroUsdMatrix?.["2k"]).toBeUndefined();
  });

  it("fills an empty resolution table on resolved profiles and quotes it directly", () => {
    const tariffs = snapshot({
      "video-seedance-2-fast": { resolutionPerSecondMicroUsd: { "1080p": 40_000 } },
    });
    const resolved = resolveEffectivePricingProfile("video-seedance-2-fast", tariffs);
    expect(resolved.resolutionDurationMicroUsdMatrix?.["1080p"]?.[4]).toBe(160_000);
    expect(resolved.resolutionDurationMicroUsdMatrix?.["1080p"]?.[15]).toBe(600_000);

    expect(
      videoQuote({ modelId: "seedance-2.0-fast", resolution: "1080p", duration: 4 }, tariffs)
        .supplierMicroUsd,
    ).toBe(160_000);
    expect(
      videoQuote({ modelId: "seedance-2.0-fast", resolution: "1080p", duration: 15 }, tariffs)
        .supplierMicroUsd,
    ).toBe(600_000);
    expect(
      videoQuote({ modelId: "seedance-2.0-fast", resolution: "480p", duration: 5 }, tariffs)
        .supplierMicroUsd,
    ).toBe(281_000);
  });

  it("keeps per-duration table, scalar override, and empty-override behavior", () => {
    const tariffs = snapshot({
      "video-seedance-2": { perSecondMicroUsd: 18_000 },
      "video-kling-45": { perSecondMicroUsd: 18_000 },
      "video-fast": { perSecondMicroUsd: 18_000 },
      "video-veo": { baseMicroUsd: 99_999 },
    });
    const cases: VideoCase[] = [
      { modelId: "seedance-2.0", resolution: "720p", duration: 5, supplierMicroUsd: 710_000 },
      { modelId: "seedance-2.0", resolution: "720p", duration: 20, supplierMicroUsd: 2_840_000 },
      { modelId: "seedance-2.0", resolution: "480p", duration: 5, supplierMicroUsd: 330_000 },
      { modelId: "kling-v4.5-preview", resolution: "480p", duration: 5, supplierMicroUsd: 294_120 },
      {
        modelId: "kling-v4.5-preview",
        resolution: "1080p",
        duration: 46,
        supplierMicroUsd: 828_000,
      },
      { modelId: "veo-3.1-fast-generate-preview", duration: 5, supplierMicroUsd: 90_000 },
      { modelId: "veo-3.1-fast-generate-preview", duration: 20, supplierMicroUsd: 360_000 },
      { modelId: "veo-3.1-generate-preview", duration: 5, supplierMicroUsd: 1_000_000 },
      { modelId: "veo-3.1-generate-preview", duration: 20, supplierMicroUsd: 1_999_980 },
    ];
    for (const video of cases) {
      expect(videoQuote(video, tariffs).supplierMicroUsd, JSON.stringify(video)).toBe(
        video.supplierMicroUsd,
      );
    }

    const empty = snapshot({
      "video-seedance-2": {
        baseMicroUsd: 54_321,
        perSecondMicroUsd: 12_345,
        resolutionPerSecondMicroUsd: {},
      },
      "video-kling-45": {
        baseMicroUsd: 54_321,
        perSecondMicroUsd: 12_345,
        resolutionPerSecondMicroUsd: {},
      },
      "video-fast": {
        baseMicroUsd: 54_321,
        perSecondMicroUsd: 12_345,
        resolutionPerSecondMicroUsd: {},
      },
    });
    expect(
      videoQuote({ modelId: "seedance-2.0", resolution: "720p", duration: 5 }, empty)
        .supplierMicroUsd,
    ).toBe(710_000);
    expect(
      videoQuote({ modelId: "seedance-2.0", resolution: "720p", duration: 20 }, empty)
        .supplierMicroUsd,
    ).toBe(2_840_000);
    expect(
      videoQuote({ modelId: "kling-v4.5-preview", resolution: "1080p", duration: 46 }, empty)
        .supplierMicroUsd,
    ).toBe(567_870);
    expect(
      videoQuote({ modelId: "veo-3.1-fast-generate-preview", duration: 5 }, empty).supplierMicroUsd,
    ).toBe(61_725);
    expect(
      videoQuote({ modelId: "veo-3.1-fast-generate-preview", duration: 20 }, empty)
        .supplierMicroUsd,
    ).toBe(246_900);
  });

  it("keeps HappyWan and Muse input seconds, tier mapping, and reference images", () => {
    expect(
      videoQuote({
        modelId: "happywan",
        resolution: "720p",
        duration: 5,
        referenceImageCount: 3,
        referenceVideoSeconds: [1.2, 2.5],
      }).supplierMicroUsd,
    ).toBe(900_000);
    expect(
      videoQuote({
        modelId: "happywan",
        resolution: "768p",
        duration: 5,
        referenceImageCount: 7,
        referenceVideoSeconds: [3],
      }).supplierMicroUsd,
    ).toBe(1_100_000);
    expect(
      videoQuote({
        modelId: "happywan-prime",
        resolution: "720p",
        duration: 5,
        referenceImageCount: 3,
        referenceVideoSeconds: [1.2, 2.5],
      }).supplierMicroUsd,
    ).toBe(1_036_000);
    expect(
      videoQuote(
        {
          modelId: "happywan",
          resolution: "720p",
          duration: 5,
          referenceImageCount: 3,
          referenceVideoSeconds: [1.2, 2.5],
        },
        snapshot({
          "video-happywan": {
            baseMicroUsd: 44_444,
            perSecondMicroUsd: 31_337,
            resolutionPerSecondMicroUsd: { "720p": 75_000 },
            inputResolutionPerSecondMicroUsd: { "720p": 20_000 },
            freeReferenceImages: 2,
            referenceImageMicroUsd: 500,
          },
        }),
      ).supplierMicroUsd,
    ).toBe(455_500);

    const inputOverride = snapshot({
      "video-happywan": {
        inputResolutionPerSecondMicroUsd: { "720p": 20_000, "1080p": 33_000 },
      },
      "video-happywan-prime": { inputResolutionPerSecondMicroUsd: { "1080p": 33_000 } },
    });
    expect(
      videoQuote(
        {
          modelId: "happywan",
          resolution: "720p",
          duration: 5,
          referenceVideoSeconds: [1.2, 2.5],
        },
        inputOverride,
      ).supplierMicroUsd,
    ).toBe(580_000);
    expect(
      videoQuote(
        { modelId: "happywan", resolution: "768p", duration: 5, referenceVideoSeconds: [3] },
        inputOverride,
      ).supplierMicroUsd,
    ).toBe(599_000);
    expect(
      videoQuote(
        {
          modelId: "happywan-prime",
          resolution: "768p",
          duration: 5,
          referenceVideoSeconds: [3],
        },
        inputOverride,
      ).supplierMicroUsd,
    ).toBe(799_000);

    const refOverride = snapshot({
      "video-minimax-h3": { freeReferenceImages: 1, referenceImageMicroUsd: 5_000 },
      "video-grok-imagine-1-5": { freeReferenceImages: 1, referenceImageMicroUsd: 5_000 },
    });
    expect(
      videoQuote({
        modelId: "minimax-h3",
        resolution: "768p",
        duration: 5,
        referenceImageCount: 7,
      }).supplierMicroUsd,
    ).toBe(480_000);
    expect(
      videoQuote(
        {
          modelId: "minimax-h3",
          resolution: "768p",
          duration: 5,
          referenceImageCount: 7,
        },
        refOverride,
      ).supplierMicroUsd,
    ).toBe(430_000);
    expect(
      videoQuote({
        modelId: "grok-imagine-video-1.5",
        resolution: "480p",
        duration: 5,
        referenceImageCount: 2,
      }).supplierMicroUsd,
    ).toBe(498_750);
    expect(
      videoQuote(
        {
          modelId: "grok-imagine-video-1.5",
          resolution: "480p",
          duration: 5,
          referenceImageCount: 2,
        },
        refOverride,
      ).supplierMicroUsd,
    ).toBe(480_000);
    expect(() => quoteVideoMicroUsd({ modelId: "minimax-h3", referenceImageCount: -1 })).toThrow(
      "referenceImageCount must be a non-negative integer",
    );

    const muse = videoQuote({
      modelId: "muse-video-2",
      duration: 5,
      referenceImageCount: 3,
      referenceVideoSeconds: [1.2, 2.5],
    });
    expect(muse.supplierMicroUsd).toBe(696_000);
    expect(muse.microUsd).toBe(835_200);
    expect(muse.breakdown.quantity).toBe(8.7);
    expect(() =>
      quoteVideoMicroUsd({ modelId: "muse-video-2", referenceVideoSeconds: [0] }),
    ).toThrow("Invalid Muse Video 2 input duration");
    expect(
      quoteVideoMicroUsd(
        { modelId: "muse-video-2", duration: 5 },
        { tariffs: snapshot({ "video-muse-video-2": { baseMicroUsd: 100_000 } }), nowMs: NOW_MS },
      ).supplierMicroUsd,
    ).toBe(500_000);
  });

  it("keeps video edit duration fallbacks and overrides", () => {
    const cases: Array<{
      resolution?: VideoResolution;
      duration: number;
      supplierMicroUsd: number;
    }> = [
      { resolution: "1080p", duration: 5, supplierMicroUsd: 2_800_000 },
      { resolution: "720p", duration: 5, supplierMicroUsd: 1_400_000 },
      { resolution: "480p", duration: 5, supplierMicroUsd: 1_400_000 },
      { resolution: "1080p", duration: 16, supplierMicroUsd: 8_960_000 },
    ];
    for (const entry of cases) {
      const quote = quoteVideoEditMicroUsd(
        {
          ...(entry.resolution === undefined ? {} : { resolution: entry.resolution }),
          duration: entry.duration,
        },
        { tariffs: null, nowMs: NOW_MS },
      );
      expect(quote.supplierMicroUsd, JSON.stringify(entry)).toBe(entry.supplierMicroUsd);
    }

    const override = snapshot({
      "video-edit-happy-horse": {
        resolutionPerSecondMicroUsd: { "720p": 75_000 },
        perSecondMicroUsd: 18_000,
      },
    });
    expect(
      quoteVideoEditMicroUsd(
        { resolution: "720p", duration: 5 },
        { tariffs: override, nowMs: NOW_MS },
      ).supplierMicroUsd,
    ).toBe(375_000);
    expect(
      quoteVideoEditMicroUsd(
        { resolution: "720p", duration: 20 },
        { tariffs: override, nowMs: NOW_MS },
      ).supplierMicroUsd,
    ).toBe(1_500_000);
    expect(
      quoteVideoEditMicroUsd(
        { resolution: "1080p", duration: 16 },
        { tariffs: override, nowMs: NOW_MS },
      ).supplierMicroUsd,
    ).toBe(8_960_000);
  });

  it("keeps promo window boundaries, supplier cost, and rounding", () => {
    const tariffs = snapshot(
      {
        "video-seedance-2": {
          promo: { multiplier: 0.555, startsAt: PROMO_START, endsAt: PROMO_END },
        },
      },
      0.17,
    );
    const start = Date.parse(PROMO_START);
    const end = Date.parse(PROMO_END);
    const request = {
      modelId: "seedance-2.0" as const,
      resolution: "720p" as const,
      duration: 5,
    };

    const before = quoteVideoMicroUsd(request, { tariffs, nowMs: start - 1 });
    expect(before.supplierMicroUsd).toBe(710_000);
    expect(before.microUsd).toBe(830_700);

    for (const nowMs of [start, end - 1]) {
      const active = quoteVideoMicroUsd(request, { tariffs, nowMs });
      expect(active.supplierMicroUsd).toBe(710_000);
      expect(active.microUsd).toBe(461_039);
    }

    const expired = quoteVideoMicroUsd(request, { tariffs, nowMs: end });
    expect(expired.supplierMicroUsd).toBe(710_000);
    expect(expired.microUsd).toBe(830_700);
  });
});
