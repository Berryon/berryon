import type { KlingLongImageLength } from "../lib/kling-long-image";
import {
  KLING_LONG_IMAGE_OUTPUT_USD,
  KLING_LONG_IMAGE_REFERENCE_USD,
} from "../lib/kling-long-image";
import type { AspectRatio, ImageQuality, ImageSize, VideoResolution } from "../schemas/ai-image";

export type PricingProfileId =
  | "image-basic"
  | "image-nano21"
  | "image-premium"
  | "image-flat"
  | "image-flux3"
  | "image-flux3-klein"
  | "image-ideogram"
  | "image-seedream-lite"
  | "image-seedream-pro"
  | "image-seedream-55"
  | "image-kling-long"
  | "image-kling-v4"
  | "image-matrix"
  | "image-gpt2"
  | "image-gpt25"
  | "image-midjourney"
  | "video-fast"
  | "video-kling"
  | "video-veo"
  | "video-seedance"
  | "video-seedance-2-5"
  | "video-seedance-2-5-flash"
  | "video-seedance-2"
  | "video-seedance-2-fast"
  | "video-happy-horse"
  | "video-edit-happy-horse"
  | "video-minimax-h3"
  | "video-grok-imagine-1-5"
  | "video-magi-2"
  | "image-edit"
  | "image-layerize"
  | "image-bria-delayer"
  | "image-expand"
  | "image-upscale"
  | "background-remove";

export interface PricingProfile {
  id: PricingProfileId;
  baseCredits: number;
  roundingUnit?: number;
  /**
   * Per-size credits table. When present, quoteImageCredits uses this
   * directly instead of baseCredits.
   */
  sizeCreditsMatrix?: Partial<Record<ImageSize, number>>;
  referenceImageCredits?: number;
  /**
   * Per-duration credits table. When present, quoteVideoCredits uses this
   * directly.
   */
  durationCreditsMatrix?: Record<number, number>;
  resolutionDurationCreditsMatrix?: Partial<Record<VideoResolution, Record<number, number>>>;
  /**
   * Precomputed (quality, aspectRatio) → per-image credits matrix. Used
   * by gpt-image-1.5.
   */
  qualityAspectMatrix?: Partial<Record<ImageQuality, Partial<Record<AspectRatio, number>>>>;
  /**
   * (documented size bucket, quality) → credits matrix. For models
   * that expose free W×H (gpt-image-2): user dimensions are rounded up
   * to the nearest bucket by total pixel count, then the quality row
   * determines credits.
   */
  sizeQualityMatrix?: {
    autoMaxPixels?: number;
    buckets: Array<{
      maxPixels: number;
      credits: Record<ImageQuality, number>;
    }>;
  };
  /**
   * Output-tier USD plus a per-reference USD. quoteImageCredits converts the
   * sum with creditsFromUsdCost, the same rate as the other image profiles.
   */
  longImageUsd?: {
    referenceUsd: number;
    ecommerce: Record<KlingLongImageLength, Record<"1K" | "2K", number>>;
    webpage: Record<"1K" | "2K", number>;
  };
}

// Usage-side conversion: supplier USD cost -> user-facing credits.
// 133.333... keeps GPT Image 2's common $0.05-$0.06 medium generation
// at 8 credits after ceil2 rounding, matching the subscription comparison
// point while preserving one shared rate for cost-derived profiles.
export const COST_USD_TO_CREDITS_RATE = 400 / 3;
const DEFAULT_ROUNDING_UNIT = 2;

export function creditsFromUsdCost(
  costUsd: number,
  roundingUnit = DEFAULT_ROUNDING_UNIT,
  minCredits = roundingUnit,
) {
  const rawCredits = costUsd * COST_USD_TO_CREDITS_RATE;
  return Math.max(minCredits, Math.ceil((rawCredits - 1e-9) / roundingUnit) * roundingUnit);
}

/**
 * Converts an upstream supplier public list USD price into exact 1-cent Berryon credits
 * (`1 credit = $0.01 USD`, rounded up to the nearest integer credit, minimum 1).
 */
export function creditsFromPublicListUsd(listUsd: number): number {
  return Math.max(1, Math.ceil(listUsd / 0.01 - 1e-9));
}

function durationCreditsFromSecondCost(costPerSecondUsd: number, durations: readonly number[]) {
  return Object.fromEntries(
    durations.map((duration) => [duration, creditsFromUsdCost(costPerSecondUsd * duration)]),
  ) as Record<number, number>;
}

function durationCreditsFromPublicList(listUsdPerSecond: number, durations: readonly number[]) {
  return Object.fromEntries(
    durations.map((duration) => [duration, creditsFromPublicListUsd(listUsdPerSecond * duration)]),
  ) as Record<number, number>;
}

const DURATIONS_1_TO_15 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const;
const DURATIONS_3_TO_15 = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const;
const DURATIONS_4_TO_15 = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const;
// APIMart Gold catalog, 2026-10-10: after_discount USD per output second.
const MINIMAX_H3_768P_USD_PER_SECOND = 0.05712;
const MINIMAX_H3_2K_USD_PER_SECOND = 0.09144;
const GROK_IMAGINE_15_480_USD_PER_SECOND = 0.064;
const GROK_IMAGINE_15_720_USD_PER_SECOND = 0.112;
const GROK_IMAGINE_15_1080_USD_PER_SECOND = 0.2;
const MAGI_2_USD_PER_SECOND = 0.08;
const MAGI_2_DURATIONS = Array.from({ length: 27 }, (_, index) => index + 4);
const SEEDANCE_2_PUBLIC_480_USD_PER_SECOND = 0.066;
const SEEDANCE_2_PUBLIC_720_USD_PER_SECOND = 0.142;
const SEEDANCE_2_5_PUBLIC_480_USD_PER_SECOND = 0.0968;
const SEEDANCE_2_5_PUBLIC_720_USD_PER_SECOND = 0.216;
const SEEDANCE_2_5_PUBLIC_1080_USD_PER_SECOND = 0.5346;
const SEEDANCE_2_5_DURATIONS = Array.from({ length: 27 }, (_, i) => i + 4);
const SEEDANCE_2_FAST_720_USD_PER_SECOND = 0.2419;
const VIDEO_480P_TO_720P_PIXEL_RATIO = (854 * 480) / (1280 * 720);
const VIDEO_1080P_TO_720P_PIXEL_RATIO = (1920 * 1080) / (1280 * 720);
const IDEOGRAM_ASPECT_RATIOS = [
  "auto",
  "1:1",
  "3:2",
  "2:3",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
] as const;

// Formula: credits = ceil2(supplier_cost_usd × COST_USD_TO_CREDITS_RATE), where ceil2(x) =
// Math.ceil(x / 2) * 2 (rounds UP to the next even credit, minimum 2).
// User-facing package prices come from packages/shared/src/config/pricing.ts.
//
// All numbers below are derived from supplier per-call pricing plus the
// shared usage conversion rate above. Treat this as the user-facing
// consumption anchor, not a live supplier passthrough: APIMart savings should
// only change credit profiles when we intentionally reprice the product.
// Credit-package margin still lives on the selling side.
export const PRICING_PROFILES: Record<PricingProfileId, PricingProfile> = {
  "image-nano21": {
    id: "image-nano21",
    // Fixed product quotes, with a buffer above fal's medium-thinking examples
    // ($0.040 / $0.059 / $0.134). References add input tokens on the edit API.
    // ponytail: fixed quotes with medium thinking and a 4000-character prompt cap;
    // recalibrate these anchors from real bills if supplier usage drifts.
    baseCredits: creditsFromUsdCost(0.06),
    roundingUnit: 2,
    referenceImageCredits: 2,
    sizeCreditsMatrix: {
      "1K": creditsFromUsdCost(0.06),
      "2K": creditsFromUsdCost(0.08),
      "4K": creditsFromUsdCost(0.16),
    },
  },
  "image-bria-delayer": {
    id: "image-bria-delayer",
    baseCredits: creditsFromUsdCost(0.3),
    roundingUnit: 2,
  },
  // nano-banana-2 APIMart public list: 0.5K/1K=$0.015, 2K=$0.0175, 3K/4K=$0.0225.
  "image-basic": {
    id: "image-basic",
    baseCredits: creditsFromPublicListUsd(0.015), // 1K anchor (used when size not in matrix)
    roundingUnit: 1,
    sizeCreditsMatrix: {
      "0.5K": creditsFromPublicListUsd(0.015),
      "1K": creditsFromPublicListUsd(0.015),
      "2K": creditsFromPublicListUsd(0.0175),
      "3K": creditsFromPublicListUsd(0.0225),
      "4K": creditsFromPublicListUsd(0.0225),
    },
  },
  // nano-banana-pro APIMart public list: 1K/2K=$0.025, 3K/4K=$0.0375.
  "image-premium": {
    id: "image-premium",
    baseCredits: creditsFromPublicListUsd(0.025), // 1K anchor
    roundingUnit: 1,
    sizeCreditsMatrix: {
      "1K": creditsFromPublicListUsd(0.025),
      "2K": creditsFromPublicListUsd(0.025),
      "3K": creditsFromPublicListUsd(0.0375),
      "4K": creditsFromPublicListUsd(0.0375),
    },
  },
  // Shared flat-rate profile for seedream-4.5 and flux-2-pro. Preserve their
  // current 6-credit band independently from provider-specific repricing.
  "image-flat": {
    id: "image-flat",
    baseCredits: creditsFromUsdCost(0.035),
    roundingUnit: 2,
  },
  "image-flux3": {
    id: "image-flux3",
    // ponytail: only the regular 1K price is confirmed; verify 2K/4K pricing before enabling them.
    baseCredits: creditsFromUsdCost(0.048),
    roundingUnit: 2,
  },
  // APIMart Gold catalog, 2026-10-21. Live 1K text-to-image and edit both cost $0.0072.
  // 2K $0.0112 and 4K $0.0288 are the same catalog's after_discount prices.
  "image-flux3-klein": {
    id: "image-flux3-klein",
    baseCredits: creditsFromUsdCost(0.0072),
    roundingUnit: 2,
    sizeCreditsMatrix: {
      "1K": creditsFromUsdCost(0.0072),
      "2K": creditsFromUsdCost(0.0112),
      "4K": creditsFromUsdCost(0.0288),
    },
  },
  "image-ideogram": {
    id: "image-ideogram",
    baseCredits: creditsFromUsdCost(0.06),
    roundingUnit: 2,
    qualityAspectMatrix: {
      low: Object.fromEntries(
        IDEOGRAM_ASPECT_RATIOS.map((ratio) => [ratio, creditsFromUsdCost(0.03)]),
      ),
      medium: Object.fromEntries(
        IDEOGRAM_ASPECT_RATIOS.map((ratio) => [ratio, creditsFromUsdCost(0.06)]),
      ),
      high: Object.fromEntries(
        IDEOGRAM_ASPECT_RATIOS.map((ratio) => [ratio, creditsFromUsdCost(0.22)]),
      ),
    },
  },
  // Seedream 5 Lite fal.ai public list: $0.035 per output.
  "image-seedream-lite": {
    id: "image-seedream-lite",
    baseCredits: creditsFromPublicListUsd(0.035),
    roundingUnit: 1,
  },
  // Seedream 5 Pro APIMart public list: 1K=$0.045, 2K/4K=$0.090 per output.
  // Reference-image input is intentionally absorbed into this quote.
  "image-seedream-pro": {
    id: "image-seedream-pro",
    baseCredits: creditsFromPublicListUsd(0.045),
    roundingUnit: 1,
    sizeCreditsMatrix: {
      "1K": creditsFromPublicListUsd(0.045),
      "2K": creditsFromPublicListUsd(0.09),
      "4K": creditsFromPublicListUsd(0.09),
    },
  },
  // Seedream 5.5 via APIMart, probed 2026-11-11: 1K text-to-image $0.013,
  // 2K text-to-image $0.02275, 2K with two reference images $0.03315. The 1K
  // quote adds the measured two-reference delta ($0.0104) and absorbs it.
  // Kling Image 4.0 via APIMart, probed 2026-11-24: 2K and 4K both bill $0.057144
  // per output image; 8K is not exposed. Reference images bill separately upstream
  // and are absorbed into this quote.
  "image-kling-v4": {
    id: "image-kling-v4",
    baseCredits: creditsFromUsdCost(0.057144),
    roundingUnit: 2,
  },
  "image-seedream-55": {
    id: "image-seedream-55",
    baseCredits: creditsFromPublicListUsd(0.02),
    roundingUnit: 1,
    sizeCreditsMatrix: {
      "1K": creditsFromPublicListUsd(0.02),
      "2K": creditsFromPublicListUsd(0.035),
      "4K": creditsFromPublicListUsd(0.035),
    },
  },
  // Kling Image 4.0 Long Image. Gold list: output tier + reference count × $0.0029.
  // Tiers are kling-v4-long-image@1K-SHORT … @2K-WEBPAGE, plus @input.
  "image-kling-long": {
    id: "image-kling-long",
    baseCredits: creditsFromUsdCost(KLING_LONG_IMAGE_OUTPUT_USD.ecommerce.medium["1K"]),
    roundingUnit: 2,
    longImageUsd: {
      referenceUsd: KLING_LONG_IMAGE_REFERENCE_USD,
      ecommerce: KLING_LONG_IMAGE_OUTPUT_USD.ecommerce,
      webpage: KLING_LONG_IMAGE_OUTPUT_USD.webpage,
    },
  },
  // APIMart Midjourney Imagine public list is $0.0688 per four-image grid (7 credits).
  // Berryon models that as 1.75 credits per returned image so one 4-image call costs 7 credits.
  "image-midjourney": {
    id: "image-midjourney",
    baseCredits: 1.75,
    roundingUnit: 1,
  },
  // gpt-image-1.5: (quality, aspectRatio) per-image credit matrix.
  "image-matrix": {
    id: "image-matrix",
    baseCredits: 0, // unused
    roundingUnit: 1,
    qualityAspectMatrix: {
      // 1:1 1024²: APIMart public list low $0.0199 / med $0.0349 / high $0.1199
      // 3:2 1536×1024: low $0.013 / med $0.050 / high $0.199
      // 2:3 1024×1536: low $0.013 / med $0.051 / high $0.200
      low: {
        "1:1": creditsFromPublicListUsd(0.0199),
        "3:2": creditsFromPublicListUsd(0.013),
        "2:3": creditsFromPublicListUsd(0.013),
      },
      medium: {
        "1:1": creditsFromPublicListUsd(0.0349),
        "3:2": creditsFromPublicListUsd(0.05),
        "2:3": creditsFromPublicListUsd(0.051),
      },
      high: {
        "1:1": creditsFromPublicListUsd(0.1199),
        "3:2": creditsFromPublicListUsd(0.199),
        "2:3": creditsFromPublicListUsd(0.2),
      },
    },
  },
  // GPT Image 2.5 / 2.6: APIMart public list 1K low $0.0199 / medium $0.0349 / high $0.1199,
  // with larger pixel buckets scaled coherently at 1 credit = $0.01 USD.
  "image-gpt25": {
    id: "image-gpt25",
    baseCredits: creditsFromPublicListUsd(0.0349),
    roundingUnit: 1,
    sizeQualityMatrix: {
      autoMaxPixels: 1_048_576,
      buckets: [
        {
          maxPixels: 1048576,
          credits: {
            low: creditsFromPublicListUsd(0.0199),
            medium: creditsFromPublicListUsd(0.0349),
            high: creditsFromPublicListUsd(0.1199),
          },
        },
        {
          maxPixels: 4194304,
          credits: {
            low: 2,
            medium: 4,
            high: 12,
          },
        },
        {
          maxPixels: 8294400,
          credits: {
            low: 3,
            medium: 6,
            high: 24,
          },
        },
      ],
    },
  },
  // gpt-image-2: historical per-size/per-quality credit table. User picks free W×H; we
  // round up to nearest documented size bucket by total pixel count.
  "image-gpt2": {
    id: "image-gpt2",
    baseCredits: 0, // unused
    roundingUnit: 2,
    sizeQualityMatrix: {
      // fal accepts image_size: "auto". A live medium-quality probe on
      // 2026-05-24 returned 1254×1254, which lands just under the 1024×1536
      // documented bucket. Keep auto in that band instead of charging as 4K.
      autoMaxPixels: 1_572_864,
      buckets: [
        // 1024×768 = 786,432 px. fal: $0.01/$0.04/$0.15
        {
          maxPixels: 786_432,
          credits: {
            low: creditsFromUsdCost(0.01),
            medium: creditsFromUsdCost(0.04),
            high: creditsFromUsdCost(0.15),
          },
        },
        // 1024×1024 = 1,048,576 px. fal: $0.01/$0.06/$0.22
        {
          maxPixels: 1_048_576,
          credits: {
            low: creditsFromUsdCost(0.01),
            medium: creditsFromUsdCost(0.06),
            high: creditsFromUsdCost(0.22),
          },
        },
        // 1024×1536 = 1,572,864 px. fal: $0.01/$0.05/$0.17
        {
          maxPixels: 1_572_864,
          credits: {
            low: creditsFromUsdCost(0.01),
            medium: creditsFromUsdCost(0.05),
            high: creditsFromUsdCost(0.17),
          },
        },
        // 1920×1080 = 2,073,600 px. fal: $0.01/$0.04/$0.16
        {
          maxPixels: 2_073_600,
          credits: {
            low: creditsFromUsdCost(0.01),
            medium: creditsFromUsdCost(0.04),
            high: creditsFromUsdCost(0.16),
          },
        },
        // 2560×1440 = 3,686,400 px. fal: $0.01/$0.06/$0.23
        {
          maxPixels: 3_686_400,
          credits: {
            low: creditsFromUsdCost(0.01),
            medium: creditsFromUsdCost(0.06),
            high: creditsFromUsdCost(0.23),
          },
        },
        // 3840×2160 = 8,294,400 px. fal: $0.02/$0.11/$0.41
        {
          maxPixels: 8_294_400,
          credits: {
            low: creditsFromUsdCost(0.02),
            medium: creditsFromUsdCost(0.11),
            high: creditsFromUsdCost(0.41),
          },
        },
      ],
    },
  },
  // veo-3.1-fast APIMart public list: $0.10/s (4s = 40 credits).
  "video-fast": {
    id: "video-fast",
    baseCredits: creditsFromPublicListUsd(0.1), // per-second anchor
    roundingUnit: 1,
    durationCreditsMatrix: durationCreditsFromPublicList(0.1, [4, 5, 6, 7, 8]),
  },
  // kling-v3-pro APIMart public list: $0.112/s (5s = 56 credits).
  "video-kling": {
    id: "video-kling",
    baseCredits: creditsFromPublicListUsd(0.112), // per-second anchor
    roundingUnit: 1,
    durationCreditsMatrix: durationCreditsFromPublicList(0.112, DURATIONS_3_TO_15),
  },
  // veo-3.1 full APIMart public list: $0.20/s (4s = 80 credits).
  "video-veo": {
    id: "video-veo",
    baseCredits: creditsFromPublicListUsd(0.2), // per-second anchor
    roundingUnit: 1,
    durationCreditsMatrix: durationCreditsFromPublicList(0.2, [4, 5, 6, 7, 8]),
  },
  // seedance-v1.5-pro historical credit profile: $0.052/s.
  "video-seedance": {
    id: "video-seedance",
    baseCredits: creditsFromUsdCost(0.052), // per-second anchor
    roundingUnit: 2,
    durationCreditsMatrix: durationCreditsFromSecondCost(0.052, [4, 5, 6, 7, 8, 9, 10, 11, 12]),
  },
  // seedance-2.0 APIMart public list: 480p $0.066/s, 720p $0.142/s, 1080p pixel-scaled from 720p.
  "video-seedance-2": {
    id: "video-seedance-2",
    baseCredits: creditsFromPublicListUsd(SEEDANCE_2_PUBLIC_720_USD_PER_SECOND),
    roundingUnit: 1,
    resolutionDurationCreditsMatrix: {
      "480p": durationCreditsFromPublicList(
        SEEDANCE_2_PUBLIC_480_USD_PER_SECOND,
        DURATIONS_4_TO_15,
      ),
      "720p": durationCreditsFromPublicList(
        SEEDANCE_2_PUBLIC_720_USD_PER_SECOND,
        DURATIONS_4_TO_15,
      ),
      "1080p": durationCreditsFromPublicList(
        SEEDANCE_2_PUBLIC_720_USD_PER_SECOND * VIDEO_1080P_TO_720P_PIXEL_RATIO,
        DURATIONS_4_TO_15,
      ),
    },
  },
  // seedance-2.5 APIMart public list: 480p $0.0968/s, 720p $0.216/s, 1080p $0.5346/s.
  "video-seedance-2-5": {
    id: "video-seedance-2-5",
    baseCredits: creditsFromPublicListUsd(SEEDANCE_2_5_PUBLIC_720_USD_PER_SECOND),
    roundingUnit: 1,
    resolutionDurationCreditsMatrix: {
      "480p": durationCreditsFromPublicList(
        SEEDANCE_2_5_PUBLIC_480_USD_PER_SECOND,
        SEEDANCE_2_5_DURATIONS,
      ),
      "720p": durationCreditsFromPublicList(
        SEEDANCE_2_5_PUBLIC_720_USD_PER_SECOND,
        SEEDANCE_2_5_DURATIONS,
      ),
      "1080p": durationCreditsFromPublicList(
        SEEDANCE_2_5_PUBLIC_1080_USD_PER_SECOND,
        SEEDANCE_2_5_DURATIONS,
      ),
    },
  },
  // APIMart Gold list prices checked 2026-11-17. Precharge per output second:
  // 480p $0.06312, 720p $0.14192. These are catalog quotes, not a measured
  // `data.cost`. Reference-video input rates (480p $0.0384/s and 720p $0.0864/s,
  // times reference duration plus output duration) are intentionally absent:
  // Flash rejects reference video the same way Seedance 2.5 does, so those
  // jobs are not quoted at the cheaper output-only rate.
  "video-seedance-2-5-flash": {
    id: "video-seedance-2-5-flash",
    baseCredits: creditsFromUsdCost(0.14192),
    roundingUnit: 2,
    resolutionDurationCreditsMatrix: {
      "480p": durationCreditsFromSecondCost(
        0.06312,
        Array.from({ length: 27 }, (_, i) => i + 4),
      ),
      "720p": durationCreditsFromSecondCost(
        0.14192,
        Array.from({ length: 27 }, (_, i) => i + 4),
      ),
    },
  },
  // seedance-2.0-fast historical credit profile. 720p anchor is $0.2419/s;
  // 480p scales by pixel count.
  "video-seedance-2-fast": {
    id: "video-seedance-2-fast",
    baseCredits: creditsFromUsdCost(SEEDANCE_2_FAST_720_USD_PER_SECOND),
    roundingUnit: 2,
    resolutionDurationCreditsMatrix: {
      "480p": durationCreditsFromSecondCost(
        SEEDANCE_2_FAST_720_USD_PER_SECOND * VIDEO_480P_TO_720P_PIXEL_RATIO,
        DURATIONS_4_TO_15,
      ),
      "720p": durationCreditsFromSecondCost(SEEDANCE_2_FAST_720_USD_PER_SECOND, DURATIONS_4_TO_15),
      "1080p": {},
    },
  },
  "video-happy-horse": {
    id: "video-happy-horse",
    baseCredits: creditsFromUsdCost(0.28), // 1080p per-second fallback anchor
    roundingUnit: 2,
    resolutionDurationCreditsMatrix: {
      "720p": durationCreditsFromSecondCost(0.14, DURATIONS_3_TO_15),
      "1080p": durationCreditsFromSecondCost(0.28, DURATIONS_3_TO_15),
    },
  },
  "video-edit-happy-horse": {
    id: "video-edit-happy-horse",
    baseCredits: creditsFromUsdCost(0.56), // 1080p per-second fallback anchor
    roundingUnit: 2,
    resolutionDurationCreditsMatrix: {
      "720p": durationCreditsFromSecondCost(0.28, DURATIONS_3_TO_15),
      "1080p": durationCreditsFromSecondCost(0.56, DURATIONS_3_TO_15),
    },
  },
  // APIMart MiniMax-H3 Gold, verified 2026-10-10. Output seconds only.
  // 768P $0.05712/s, 2K $0.09144/s. Reference images after the free five
  // are an extra supplier charge and are not added to this quote.
  "video-minimax-h3": {
    id: "video-minimax-h3",
    baseCredits: creditsFromUsdCost(MINIMAX_H3_2K_USD_PER_SECOND),
    roundingUnit: 2,
    resolutionDurationCreditsMatrix: {
      "768p": durationCreditsFromSecondCost(MINIMAX_H3_768P_USD_PER_SECOND, DURATIONS_4_TO_15),
      "2k": durationCreditsFromSecondCost(MINIMAX_H3_2K_USD_PER_SECOND, DURATIONS_4_TO_15),
    },
  },
  // APIMart MAGI-2 Gold, $0.08 per output second. No reference surcharge and no
  // membership discount. Audio off uses the same rate. 5s at $0.40 is 54 credits.
  "video-magi-2": {
    id: "video-magi-2",
    baseCredits: creditsFromUsdCost(MAGI_2_USD_PER_SECOND),
    roundingUnit: 2,
    durationCreditsMatrix: durationCreditsFromSecondCost(MAGI_2_USD_PER_SECOND, MAGI_2_DURATIONS),
  },
  // APIMart grok-imagine-video-1.5 Gold, verified 2026-10-10.
  // 480p $0.064/s, 720p $0.112/s, 1080p $0.20/s. Per-image input is extra
  // supplier cost and is not added to this quote.
  "video-grok-imagine-1-5": {
    id: "video-grok-imagine-1-5",
    baseCredits: creditsFromUsdCost(GROK_IMAGINE_15_720_USD_PER_SECOND),
    roundingUnit: 2,
    resolutionDurationCreditsMatrix: {
      "480p": durationCreditsFromSecondCost(GROK_IMAGINE_15_480_USD_PER_SECOND, DURATIONS_1_TO_15),
      "720p": durationCreditsFromSecondCost(GROK_IMAGINE_15_720_USD_PER_SECOND, DURATIONS_1_TO_15),
      "1080p": durationCreditsFromSecondCost(
        GROK_IMAGINE_15_1080_USD_PER_SECOND,
        DURATIONS_1_TO_15,
      ),
    },
  },
  // Inpaint retail price retained at 12 credits (historical $0.08 anchor).
  // APIMart GPT Image 2 uses medium/1K; this is not a current supplier-cost quote.
  "image-edit": {
    id: "image-edit",
    baseCredits: creditsFromUsdCost(0.08),
    roundingUnit: 2,
  },
  // Seedream 5 Pro Layerize bills per generated layer. This profile describes
  // provider-equivalent cost; product billing reserves at most 32 user credits,
  // settles from the returned layer count, and sponsors any cost above the cap.
  "image-layerize": {
    id: "image-layerize",
    baseCredits: creditsFromUsdCost(0.03375 * 17),
    roundingUnit: 2,
  },
  // Expand uses Flux 2 Pro Outpaint. The real quote is output-MP based in
  // quoteExpandCredits(); this flat value is only the 1MP fallback floor.
  "image-expand": {
    id: "image-expand",
    baseCredits: creditsFromUsdCost(0.03),
    roundingUnit: 2,
  },
  // Upscale via fal-ai/seedvr/upscale/image. fal charges $0.001 per
  // OUTPUT megapixel — see quoteUpscaleCredits in lib/quote-credits.ts
  // for the per-MP formula. The MIN_CREDITS floor (5) dominates for
  // small images so users see a flat-feeling charge.
  "image-upscale": {
    id: "image-upscale",
    baseCredits: 5,
    roundingUnit: 5,
  },
  // Background removal (fal Bria RMBG 2.0, $0.018).
  "background-remove": {
    id: "background-remove",
    baseCredits: creditsFromUsdCost(0.018),
    roundingUnit: 2,
  },
};

export function getPricingProfile(profileId: PricingProfileId): PricingProfile {
  return PRICING_PROFILES[profileId];
}
