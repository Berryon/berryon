import {
  HAPPYWAN_DURATIONS,
  HAPPYWAN_PRIME_USD_PER_SECOND,
  HAPPYWAN_STANDARD_USD_PER_SECOND,
} from "../lib/happywan";
import type { KlingLongImageLength } from "../lib/kling-long-image";
import {
  KLING_LONG_IMAGE_OUTPUT_USD,
  KLING_LONG_IMAGE_REFERENCE_USD,
} from "../lib/kling-long-image";
import { NANO_BANANA_3_LIST_USD, NANO_BANANA_3_REFERENCE_LIST_USD } from "../lib/nano-banana-3";
import { PIXVERSE_DURATIONS } from "../lib/pixverse-v7";
import type { AspectRatio, ImageQuality, ImageSize, VideoResolution } from "../schemas/ai-image";
import { usdToMicroUsd } from "./billing";
import { BERRYON_USAGE_MARKUP_RATE } from "./pricing";
import { getActivePricingTariffs } from "./pricing-tariff-store";
import type { PricingTariffSnapshot } from "./pricing-tariffs";
import {
  SEEDANCE_2_5_DURATIONS,
  SEEDANCE_2_5_PRICING_PROFILES,
  type Seedance25PricingProfileId,
} from "./seedance-2-5";

export type PricingProfileId =
  | "image-basic"
  | "image-nano21"
  | "image-nano3"
  | "image-premium"
  | "image-flat"
  | "image-seedream-45"
  | "image-flux3"
  | "image-muse-image-2"
  | "image-flux-3.1-image"
  | "image-flux-3.1-image-fast"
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
  | "video-kling-45"
  | "video-kling"
  | "video-veo"
  | "video-seedance"
  | "video-seedance-2-6"
  | "video-pixverse-v7"
  | "video-seedance-2-6-flash"
  | Seedance25PricingProfileId
  | "video-seedance-2"
  | "video-seedance-2-fast"
  | "video-happy-horse"
  | "video-edit-happy-horse"
  | "video-minimax-h3"
  | "video-grok-imagine-1-5"
  | "video-magi-2"
  | "video-muse-video-2"
  | "video-muse-video-2-fast"
  | "video-happywan"
  | "video-happywan-prime"
  | "image-edit"
  | "image-layerize"
  | "image-bria-delayer"
  | "image-angle"
  | "image-expand"
  | "video-upscale"
  | "image-upscale"
  | "image-vectorize"
  | "background-remove";

export interface PricingProfile {
  id: PricingProfileId;
  /** Flat per-output (image) or per-second (video) price in micro-USD. */
  baseMicroUsd: number;
  /** Per-size price table. When present, quoteImageMicroUsd uses it instead of baseMicroUsd. */
  sizeMicroUsdMatrix?: Partial<Record<ImageSize, number>>;
  referenceImageMicroUsd?: number;
  freeReferenceImages?: number;
  /** Per-duration price table. When present, quoteVideoMicroUsd uses it directly. */
  durationMicroUsdMatrix?: Record<number, number>;
  resolutionDurationMicroUsdMatrix?: Partial<Record<VideoResolution, Record<number, number>>>;
  /** (quality, aspectRatio) → per-image price. Used by gpt-image-1.5. */
  editQualityMicroUsd?: Partial<Record<ImageQuality, number>>;
  qualityAspectMatrix?: Partial<Record<ImageQuality, Partial<Record<AspectRatio, number>>>>;
  /**
   * (documented size bucket, quality) → price. For models that expose free
   * W×H (gpt-image-2): user dimensions round up to the nearest bucket by total
   * pixel count, then the quality row sets the price.
   */
  sizeQualityMatrix?: {
    autoMaxPixels?: number;
    buckets: Array<{
      maxPixels: number;
      microUsd: Record<ImageQuality, number>;
    }>;
  };
  /** Output-tier USD plus a per-reference USD, summed per request. */
  longImageUsd?: {
    referenceUsd: number;
    ecommerce: Record<KlingLongImageLength, Record<"1K" | "2K", number>>;
    webpage: Record<"1K" | "2K", number>;
  };
}

/**
 * Every profile stores the upstream supplier's public list price converted to
 * micro-USD, with no rounding to cents. Quotes add the usage margin on top
 * (see `applyUsageMarkupMicroUsd`).
 */
const listUsd = usdToMicroUsd;

function durationMicroUsdFromList(listUsdPerSecond: number, durations: readonly number[]) {
  const perSecond = listUsd(listUsdPerSecond);
  return Object.fromEntries(
    durations.map((duration) => [duration, perSecond * duration]),
  ) as Record<number, number>;
}

const DURATIONS_1_TO_15 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const;
const KLING_45_DURATIONS = Array.from({ length: 43 }, (_, i) => i + 3);
const DURATIONS_3_TO_15 = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const;
const DURATIONS_4_TO_15 = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const;
// 2026-12-04 APIMart live catalog & paid probe list prices:
// - nano-banana-2: list 1K $0.015, 2K $0.0175, 4K $0.0225
// - nano-banana-pro: list 1K/2K $0.025, 4K $0.0375
// - seedance-2.0: 480p $0.066/s, 720p $0.142/s
// APIMart Gold / live catalog per-output-second USD rates:
const MINIMAX_H3_768P_USD_PER_SECOND = 0.08;
const MINIMAX_H3_2K_USD_PER_SECOND = 0.13;
const GROK_IMAGINE_15_480_USD_PER_SECOND = 0.095;
const GROK_IMAGINE_15_720_USD_PER_SECOND = 0.16625;
const GROK_IMAGINE_15_1080_USD_PER_SECOND = 0.296875;
const MAGI_2_USD_PER_SECOND = 0.08;
const MAGI_2_DURATIONS = Array.from({ length: 27 }, (_, index) => index + 4);
const SEEDANCE_2_PUBLIC_480_USD_PER_SECOND = 0.066;
const SEEDANCE_2_PUBLIC_720_USD_PER_SECOND = 0.142;
const SEEDANCE_2_FAST_PUBLIC_480_USD_PER_SECOND = 0.0562;
const SEEDANCE_2_FAST_PUBLIC_720_USD_PER_SECOND = 0.121;
export const SEEDANCE_2_PUBLIC_1080_USD_PER_SECOND = 0.3544;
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

export const PRICING_PROFILES: Record<PricingProfileId, PricingProfile> = {
  "image-nano21": {
    id: "image-nano21",
    // Fixed estimate including an allowance for thinking, which fal excludes
    // from short examples. A reference at ~1,120 tokens × $1.764/M is ~$0.002.
    // Actual token usage can vary and is reconciled separately.
    baseMicroUsd: listUsd(0.06),
    referenceImageMicroUsd: listUsd(0.002),
    sizeMicroUsdMatrix: {
      "1K": listUsd(0.06),
      "2K": listUsd(0.08),
      "4K": listUsd(0.16),
    },
  },
  // APIMart `gemini-nano-banana-3` published list prices (2026-12-09 catalog):
  // 1K $0.0336, 2K $0.0504, 4K $0.1134, 8K $0.3402, plus $0.0017/reference image (1120 tokens @ $1.50/1M).
  "image-nano3": {
    id: "image-nano3",
    baseMicroUsd: listUsd(NANO_BANANA_3_LIST_USD["1K"]),
    referenceImageMicroUsd: listUsd(NANO_BANANA_3_REFERENCE_LIST_USD),
    sizeMicroUsdMatrix: {
      "1K": listUsd(NANO_BANANA_3_LIST_USD["1K"]),
      "2K": listUsd(NANO_BANANA_3_LIST_USD["2K"]),
      "4K": listUsd(NANO_BANANA_3_LIST_USD["4K"]),
      "8K": listUsd(NANO_BANANA_3_LIST_USD["8K"]),
    },
  },
  "image-bria-delayer": {
    id: "image-bria-delayer",
    baseMicroUsd: listUsd(0.3),
  },
  // 2026-12-04 APIMart public list: nano-banana-2 1K $0.015, 2K $0.0175, 4K $0.0225.
  "image-basic": {
    id: "image-basic",
    baseMicroUsd: listUsd(0.015), // 1K anchor (used when size not in matrix)
    sizeMicroUsdMatrix: {
      "0.5K": listUsd(0.015),
      "1K": listUsd(0.015),
      "2K": listUsd(0.0175),
      "3K": listUsd(0.0225),
      "4K": listUsd(0.0225),
    },
  },
  // 2026-12-04 APIMart public list: nano-banana-pro 1K/2K $0.025, 3K/4K $0.0375.
  "image-premium": {
    id: "image-premium",
    baseMicroUsd: listUsd(0.025), // 1K anchor
    sizeMicroUsdMatrix: {
      "1K": listUsd(0.025),
      "2K": listUsd(0.025),
      "3K": listUsd(0.0375),
      "4K": listUsd(0.0375),
    },
  },
  // fal-ai/bytedance/seedream/v4.5/{text-to-image,edit}, per output.
  "image-seedream-45": {
    id: "image-seedream-45",
    baseMicroUsd: listUsd(0.04),
  },
  "image-flat": {
    id: "image-flat",
    baseMicroUsd: listUsd(0.0375),
    referenceImageMicroUsd: listUsd(0.075),
    sizeMicroUsdMatrix: { "1K": listUsd(0.0375), "2K": listUsd(0.09375) },
  },
  "image-flux3": {
    id: "image-flux3",
    // ponytail: only the regular 1K price is confirmed; verify 2K/4K pricing before enabling them.
    baseMicroUsd: listUsd(0.048),
  },
  "image-muse-image-2": {
    id: "image-muse-image-2",
    baseMicroUsd: listUsd(0.01),
    sizeMicroUsdMatrix: { "1K": listUsd(0.01), "2K": listUsd(0.01) },
  },
  "image-flux-3.1-image": {
    id: "image-flux-3.1-image",
    baseMicroUsd: listUsd(0.0375),
    sizeMicroUsdMatrix: { "1K": listUsd(0.0375), "2K": listUsd(0.075), "4K": listUsd(0.35) },
  },
  "image-flux-3.1-image-fast": {
    id: "image-flux-3.1-image-fast",
    baseMicroUsd: listUsd(0.01875),
    sizeMicroUsdMatrix: { "1K": listUsd(0.01875), "2K": listUsd(0.05), "4K": listUsd(0.1375) },
  },
  "image-flux3-klein": {
    id: "image-flux3-klein",
    baseMicroUsd: listUsd(0.01125),
    sizeMicroUsdMatrix: {
      "1K": listUsd(0.01125),
      "2K": listUsd(0.0175),
      "4K": listUsd(0.045),
    },
  },
  "image-ideogram": {
    id: "image-ideogram",
    // ideogram/v4.5/edit has a distinct High tier.
    editQualityMicroUsd: { high: listUsd(0.22) },
    baseMicroUsd: listUsd(0.06),
    qualityAspectMatrix: {
      low: Object.fromEntries(IDEOGRAM_ASPECT_RATIOS.map((ratio) => [ratio, listUsd(0.03)])),
      medium: Object.fromEntries(IDEOGRAM_ASPECT_RATIOS.map((ratio) => [ratio, listUsd(0.06)])),
      high: Object.fromEntries(IDEOGRAM_ASPECT_RATIOS.map((ratio) => [ratio, listUsd(0.1)])),
    },
  },
  // Seedream 5 Lite APIMart public list (`doubao-seedream-5-0-lite`): $0.035 per output.
  "image-seedream-lite": {
    id: "image-seedream-lite",
    baseMicroUsd: listUsd(0.035),
  },
  // Seedream 5 Pro APIMart public list: 1K=$0.045, 2K/4K=$0.090 per output.
  "image-seedream-pro": {
    id: "image-seedream-pro",
    freeReferenceImages: 1,
    referenceImageMicroUsd: listUsd(0.003),
    baseMicroUsd: listUsd(0.045),
    sizeMicroUsdMatrix: {
      "1K": listUsd(0.045),
      "2K": listUsd(0.09),
      "4K": listUsd(0.09),
    },
  },
  "image-kling-v4": {
    id: "image-kling-v4",
    referenceImageMicroUsd: listUsd(0.002857),
    sizeMicroUsdMatrix: { "2K": listUsd(0.057144), "4K": listUsd(0.085715) },
    baseMicroUsd: listUsd(0.057144),
  },
  "image-seedream-55": {
    id: "image-seedream-55",
    referenceImageMicroUsd: listUsd(0.0064),
    baseMicroUsd: listUsd(0.02),
    sizeMicroUsdMatrix: {
      "1K": listUsd(0.02),
      "2K": listUsd(0.035),
      "4K": listUsd(0.035),
    },
  },
  // Kling Image 4.0 Long Image. Gold list: output tier + reference count × $0.0029.
  // Tiers are kling-v4-long-image@1K-SHORT … @2K-WEBPAGE, plus @input.
  "image-kling-long": {
    id: "image-kling-long",
    baseMicroUsd: listUsd(KLING_LONG_IMAGE_OUTPUT_USD.ecommerce.medium["1K"]),
    longImageUsd: {
      referenceUsd: KLING_LONG_IMAGE_REFERENCE_USD,
      ecommerce: KLING_LONG_IMAGE_OUTPUT_USD.ecommerce,
      webpage: KLING_LONG_IMAGE_OUTPUT_USD.webpage,
    },
  },
  // APIMart Midjourney Imagine public list is $0.0688 per four-image grid,
  // billed as $0.0172 per returned image.
  "image-midjourney": {
    id: "image-midjourney",
    baseMicroUsd: listUsd(0.0688 / 4),
  },
  // gpt-image-1.5: (quality, aspectRatio) per-image list price.
  "image-matrix": {
    id: "image-matrix",
    baseMicroUsd: 0, // unused
    qualityAspectMatrix: {
      // 1:1 1024²: APIMart public list low $0.0199 / med $0.0349 / high $0.1199
      // 3:2 1536×1024 & 2:3 1024×1536: low $0.013 / med $0.050 / high $0.199-$0.200
      low: {
        "1:1": listUsd(0.0199),
        "3:2": listUsd(0.013),
        "2:3": listUsd(0.013),
      },
      medium: {
        "1:1": listUsd(0.0349),
        "3:2": listUsd(0.05),
        "2:3": listUsd(0.05),
      },
      high: {
        "1:1": listUsd(0.1199),
        "3:2": listUsd(0.199),
        "2:3": listUsd(0.2),
      },
    },
  },
  // GPT Image 2.5 / 2.6: APIMart public list 1K low $0.0199 / medium $0.0349 / high $0.1199.
  "image-gpt25": {
    id: "image-gpt25",
    baseMicroUsd: listUsd(0.0349),
    sizeQualityMatrix: {
      autoMaxPixels: 1_048_576,
      buckets: [
        {
          maxPixels: 1048576,
          microUsd: {
            low: listUsd(0.0199),
            medium: listUsd(0.0349),
            high: listUsd(0.1199),
          },
        },
        {
          maxPixels: 4194304,
          microUsd: {
            low: listUsd(0.045),
            medium: listUsd(0.075),
            high: listUsd(0.13),
          },
        },
        {
          maxPixels: 8294400,
          microUsd: {
            low: listUsd(0.07),
            medium: listUsd(0.12),
            high: listUsd(0.2),
          },
        },
      ],
    },
  },
  // APIMart GPT Image 2 rounds up by total pixels. Cover all ratios in each tier.
  "image-gpt2": {
    id: "image-gpt2",
    baseMicroUsd: 0, // unused
    sizeQualityMatrix: {
      autoMaxPixels: 1_572_864,
      buckets: [
        // 1024×768 = 786,432 px
        {
          maxPixels: 786_432,
          microUsd: {
            low: listUsd(0.01),
            medium: listUsd(0.045),
            high: listUsd(0.17),
          },
        },
        // 1024×1024 = 1,048,576 px
        {
          maxPixels: 1_048_576,
          microUsd: {
            low: listUsd(0.01),
            medium: listUsd(0.06),
            high: listUsd(0.22),
          },
        },
        // 1024×1536 = 1,572,864 px
        {
          maxPixels: 1_572_864,
          microUsd: {
            low: listUsd(0.01),
            medium: listUsd(0.09),
            high: listUsd(0.35),
          },
        },
        // 1920×1080 = 2,073,600 px
        {
          maxPixels: 2_073_600,
          microUsd: {
            low: listUsd(0.01),
            medium: listUsd(0.09),
            high: listUsd(0.35),
          },
        },
        // 2560×1440 = 3,686,400 px
        {
          maxPixels: 3_686_400,
          microUsd: {
            low: listUsd(0.01),
            medium: listUsd(0.09),
            high: listUsd(0.35),
          },
        },
        // 3840×2160 = 8,294,400 px
        {
          maxPixels: 8_294_400,
          microUsd: {
            low: listUsd(0.02),
            medium: listUsd(0.15),
            high: listUsd(0.57),
          },
        },
      ],
    },
  },
  // veo-3.1-fast APIMart public list: $0.10/s.
  "video-fast": {
    id: "video-fast",
    baseMicroUsd: listUsd(0.1), // per-second anchor
    durationMicroUsdMatrix: durationMicroUsdFromList(0.1, [4, 5, 6, 7, 8]),
  },
  "video-kling-45": {
    id: "video-kling-45",
    baseMicroUsd: listUsd(0.220588),
    resolutionDurationMicroUsdMatrix: {
      "480p": durationMicroUsdFromList(0.058824, KLING_45_DURATIONS),
      "1080p": durationMicroUsdFromList(0.220588, KLING_45_DURATIONS),
    },
  },
  // kling-v3-pro APIMart public list: $0.112/s.
  "video-kling": {
    id: "video-kling",
    baseMicroUsd: listUsd(0.112), // per-second anchor
    durationMicroUsdMatrix: durationMicroUsdFromList(0.112, DURATIONS_3_TO_15),
  },
  // veo-3.1 full APIMart public list: $0.20/s.
  "video-veo": {
    id: "video-veo",
    baseMicroUsd: listUsd(0.2), // per-second anchor
    durationMicroUsdMatrix: durationMicroUsdFromList(0.2, [4, 5, 6, 7, 8]),
  },
  // seedance-v1.5-pro public list: $0.055/s.
  "video-seedance": {
    id: "video-seedance",
    baseMicroUsd: listUsd(0.055), // per-second anchor
    durationMicroUsdMatrix: durationMicroUsdFromList(0.055, [4, 5, 6, 7, 8, 9, 10, 11, 12]),
  },
  // 2026-12-04 APIMart public list: seedance-2.0 480p $0.066/s, 720p $0.142/s.
  // Use the published 1080p rate, including for durations outside the matrix.
  "video-seedance-2": {
    id: "video-seedance-2",
    baseMicroUsd: listUsd(SEEDANCE_2_PUBLIC_720_USD_PER_SECOND),
    resolutionDurationMicroUsdMatrix: {
      "480p": durationMicroUsdFromList(SEEDANCE_2_PUBLIC_480_USD_PER_SECOND, DURATIONS_4_TO_15),
      "720p": durationMicroUsdFromList(SEEDANCE_2_PUBLIC_720_USD_PER_SECOND, DURATIONS_4_TO_15),
      "1080p": durationMicroUsdFromList(SEEDANCE_2_PUBLIC_1080_USD_PER_SECOND, DURATIONS_4_TO_15),
    },
  },
  "video-seedance-2-6": {
    id: "video-seedance-2-6",
    baseMicroUsd: listUsd(0.25272),
    resolutionDurationMicroUsdMatrix: {
      "720p": durationMicroUsdFromList(0.25272, SEEDANCE_2_5_DURATIONS),
      "1080p": durationMicroUsdFromList(0.62208, SEEDANCE_2_5_DURATIONS),
      "4k": durationMicroUsdFromList(1.01088, SEEDANCE_2_5_DURATIONS),
    },
  },
  "video-pixverse-v7": {
    id: "video-pixverse-v7",
    baseMicroUsd: listUsd(0.071),
    resolutionDurationMicroUsdMatrix: {
      "480p": durationMicroUsdFromList(0.036, PIXVERSE_DURATIONS),
      "720p": durationMicroUsdFromList(0.071, PIXVERSE_DURATIONS),
      "1080p": durationMicroUsdFromList(0.142, PIXVERSE_DURATIONS),
      "2k": durationMicroUsdFromList(0.267, PIXVERSE_DURATIONS),
    },
  },
  "video-seedance-2-6-flash": {
    id: "video-seedance-2-6-flash",
    baseMicroUsd: listUsd(0.10152),
    resolutionDurationMicroUsdMatrix: {
      "480p": durationMicroUsdFromList(0.04992, SEEDANCE_2_5_DURATIONS),
      "720p": durationMicroUsdFromList(0.10152, SEEDANCE_2_5_DURATIONS),
      "1080p": durationMicroUsdFromList(0.20408, SEEDANCE_2_5_DURATIONS),
    },
  },
  // APIMart Gold list prices checked 2026-11-17:
  // 480p $0.06312/s, 720p $0.14192/s. Reference-video input rates
  // are intentionally absent since Flash rejects reference video.
  ...SEEDANCE_2_5_PRICING_PROFILES,
  // seedance-2.0-fast public list: 480p $0.0562/s, 720p $0.121/s.
  "video-seedance-2-fast": {
    id: "video-seedance-2-fast",
    baseMicroUsd: listUsd(SEEDANCE_2_FAST_PUBLIC_720_USD_PER_SECOND),
    resolutionDurationMicroUsdMatrix: {
      "480p": durationMicroUsdFromList(
        SEEDANCE_2_FAST_PUBLIC_480_USD_PER_SECOND,
        DURATIONS_4_TO_15,
      ),
      "720p": durationMicroUsdFromList(
        SEEDANCE_2_FAST_PUBLIC_720_USD_PER_SECOND,
        DURATIONS_4_TO_15,
      ),
      "1080p": {},
    },
  },
  // happy-horse public list: 720p $0.1625/s, 1080p $0.2875/s.
  "video-happy-horse": {
    id: "video-happy-horse",
    baseMicroUsd: listUsd(0.2875), // 1080p per-second fallback anchor
    resolutionDurationMicroUsdMatrix: {
      "720p": durationMicroUsdFromList(0.1625, DURATIONS_3_TO_15),
      "1080p": durationMicroUsdFromList(0.2875, DURATIONS_3_TO_15),
    },
  },
  // Happy Horse edit allowance per input second. Confirm input vs output units against bills.
  "video-edit-happy-horse": {
    id: "video-edit-happy-horse",
    baseMicroUsd: listUsd(0.56), // 1080p per-second fallback anchor
    resolutionDurationMicroUsdMatrix: {
      "720p": durationMicroUsdFromList(0.28, DURATIONS_3_TO_15),
      "1080p": durationMicroUsdFromList(0.56, DURATIONS_3_TO_15),
    },
  },
  "video-minimax-h3": {
    id: "video-minimax-h3",
    freeReferenceImages: 5,
    referenceImageMicroUsd: listUsd(0.04),
    baseMicroUsd: listUsd(MINIMAX_H3_2K_USD_PER_SECOND),
    resolutionDurationMicroUsdMatrix: {
      "768p": durationMicroUsdFromList(MINIMAX_H3_768P_USD_PER_SECOND, DURATIONS_4_TO_15),
      "2k": durationMicroUsdFromList(MINIMAX_H3_2K_USD_PER_SECOND, DURATIONS_4_TO_15),
    },
  },
  // APIMart MAGI-2 list price: $0.08 per output second.
  "video-magi-2": {
    id: "video-magi-2",
    baseMicroUsd: listUsd(MAGI_2_USD_PER_SECOND),
    durationMicroUsdMatrix: durationMicroUsdFromList(MAGI_2_USD_PER_SECOND, MAGI_2_DURATIONS),
  },
  // https://apimart.ai/api/pricing/models/all happywan (2026-12-27): 480P $0.05/s, 720P $0.10/s, 1080P $0.20/s.
  "video-happywan": {
    id: "video-happywan",
    baseMicroUsd: listUsd(HAPPYWAN_STANDARD_USD_PER_SECOND["1080p"]),
    resolutionDurationMicroUsdMatrix: {
      "480p": durationMicroUsdFromList(
        HAPPYWAN_STANDARD_USD_PER_SECOND["480p"],
        HAPPYWAN_DURATIONS,
      ),
      "720p": durationMicroUsdFromList(
        HAPPYWAN_STANDARD_USD_PER_SECOND["720p"],
        HAPPYWAN_DURATIONS,
      ),
      "1080p": durationMicroUsdFromList(
        HAPPYWAN_STANDARD_USD_PER_SECOND["1080p"],
        HAPPYWAN_DURATIONS,
      ),
    },
  },
  // APIMart `happywan-prime` public list (2026-12-09): 480P $0.068/s, 720P $0.14/s, 1080P $0.28/s.
  "video-happywan-prime": {
    id: "video-happywan-prime",
    baseMicroUsd: listUsd(HAPPYWAN_PRIME_USD_PER_SECOND["1080p"]),
    resolutionDurationMicroUsdMatrix: {
      "480p": durationMicroUsdFromList(HAPPYWAN_PRIME_USD_PER_SECOND["480p"], HAPPYWAN_DURATIONS),
      "720p": durationMicroUsdFromList(HAPPYWAN_PRIME_USD_PER_SECOND["720p"], HAPPYWAN_DURATIONS),
      "1080p": durationMicroUsdFromList(HAPPYWAN_PRIME_USD_PER_SECOND["1080p"], HAPPYWAN_DURATIONS),
    },
  },
  "video-grok-imagine-1-5": {
    id: "video-grok-imagine-1-5",
    referenceImageMicroUsd: listUsd(0.011875),
    baseMicroUsd: listUsd(GROK_IMAGINE_15_720_USD_PER_SECOND),
    resolutionDurationMicroUsdMatrix: {
      "480p": durationMicroUsdFromList(GROK_IMAGINE_15_480_USD_PER_SECOND, DURATIONS_1_TO_15),
      "720p": durationMicroUsdFromList(GROK_IMAGINE_15_720_USD_PER_SECOND, DURATIONS_1_TO_15),
      "1080p": durationMicroUsdFromList(GROK_IMAGINE_15_1080_USD_PER_SECOND, DURATIONS_1_TO_15),
    },
  },
  "video-muse-video-2": {
    id: "video-muse-video-2",
    baseMicroUsd: listUsd(0.015),
  },
  "video-muse-video-2-fast": {
    id: "video-muse-video-2-fast",
    baseMicroUsd: listUsd(0.08),
  },
  // Inpaint runs APIMart GPT Image 2 at medium/1K. $0.08 is the profile's
  // historical USD anchor; no separate public list price is published for edits.
  "image-edit": {
    id: "image-edit",
    baseMicroUsd: listUsd(0.08),
  },
  // Seedream 5 Pro Layerize bills per generated layer. quoteLayerizeMicroUsd
  // reserves the 17-layer maximum and settles from the returned layer count.
  "image-layerize": {
    id: "image-layerize",
    baseMicroUsd: listUsd(0.03375 * 17),
  },
  "image-angle": { id: "image-angle", baseMicroUsd: listUsd(0.035) },
  // Expand uses Flux 2 Pro Outpaint. The real quote is output-MP based in
  // quoteExpandMicroUsd(); this flat value is the 1MP price.
  "image-expand": {
    id: "image-expand",
    baseMicroUsd: listUsd(0.03),
  },
  // https://fal.ai/models/fal-ai/seedvr/upscale/video (2026-12-27) $0.001 per output MP across all frames.
  "video-upscale": { id: "video-upscale", baseMicroUsd: listUsd(0.001) },
  // Upscale via fal-ai/seedvr/upscale/image: $0.001 per output megapixel.
  "image-upscale": {
    id: "image-upscale",
    baseMicroUsd: listUsd(0.001),
  },
  // Vectorize via fal-ai/recraft/vectorize: $0.01 per SVG conversion.
  "image-vectorize": {
    id: "image-vectorize",
    baseMicroUsd: listUsd(0.01),
  },
  // Background removal (fal Bria RMBG 2.0, $0.018).
  "background-remove": {
    id: "background-remove",
    baseMicroUsd: listUsd(0.018),
  },
};

function perSecondDurationPrices(durations: Iterable<string | number>, perSecondMicroUsd: number) {
  return Object.fromEntries(
    Array.from(durations, (duration) => [Number(duration), perSecondMicroUsd * Number(duration)]),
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
    const keys = Object.keys(durations);
    rebuilt[resolution] =
      rate === undefined
        ? { ...durations }
        : perSecondDurationPrices(keys.length > 0 ? keys : allDurations, rate);
  }
  return rebuilt;
}

export function isPricingPromoActive(
  promo: { multiplier: number; startsAt?: string; endsAt: string } | undefined,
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

export function resolveEffectivePricingProfile(
  profileId: PricingProfileId,
  tariffs?: PricingTariffSnapshot | null,
): PricingProfile {
  const base = PRICING_PROFILES[profileId];
  const override = tariffs?.profiles[profileId];
  if (!override) return base;

  const scalars = resolveEffectivePricingScalars(profileId, tariffs);
  const resolved: PricingProfile = { ...base, baseMicroUsd: scalars.baseMicroUsd };
  if (scalars.referenceImageMicroUsd !== undefined)
    resolved.referenceImageMicroUsd = scalars.referenceImageMicroUsd;
  if (scalars.freeReferenceImages !== undefined)
    resolved.freeReferenceImages = scalars.freeReferenceImages;
  if (override.sizeMicroUsdMatrix) {
    resolved.sizeMicroUsdMatrix = { ...base.sizeMicroUsdMatrix, ...override.sizeMicroUsdMatrix };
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
    resolved.editQualityMicroUsd = { ...base.editQualityMicroUsd, ...override.editQualityMicroUsd };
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
  if (override.longImageUsd) resolved.longImageUsd = structuredClone(override.longImageUsd);
  return resolved;
}

export function getPricingProfile(
  profileId: PricingProfileId,
  tariffs?: PricingTariffSnapshot | null,
): PricingProfile {
  return resolveEffectivePricingProfile(
    profileId,
    tariffs === undefined ? getActivePricingTariffs() : tariffs,
  );
}
