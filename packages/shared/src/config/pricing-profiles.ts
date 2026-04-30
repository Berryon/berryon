import type { AspectRatio, ImageQuality, ImageSize, VideoResolution } from "../schemas/ai-image";

export type PricingProfileId =
  | "image-basic"
  | "image-premium"
  | "image-flat"
  | "image-matrix"
  | "image-gpt2"
  | "video-fast"
  | "video-kling"
  | "video-veo"
  | "video-seedance"
  | "video-seedance-2"
  | "video-seedance-2-fast"
  | "video-happy-horse"
  | "video-edit-happy-horse"
  | "image-edit"
  | "image-upscale"
  | "background-remove";

export interface PricingProfile {
  id: PricingProfileId;
  baseCredits: number;
  roundingUnit?: number;
  /**
   * Per-size credits table. When present, quoteImageCredits uses this
   * directly (ignoring baseCredits/sizeMultipliers). Preferred over
   * sizeMultipliers when size→cost is not a clean multiplier.
   */
  sizeCreditsMatrix?: Partial<Record<ImageSize, number>>;
  sizeMultipliers?: Partial<Record<ImageSize, number>>;
  /**
   * Per-duration credits table. When present, quoteVideoCredits uses this
   * directly. Preferred over durationMultipliers when rounding distorts a
   * clean per-second × duration relationship.
   */
  durationCreditsMatrix?: Record<number, number>;
  resolutionDurationCreditsMatrix?: Partial<Record<VideoResolution, Record<number, number>>>;
  durationMultipliers?: Partial<Record<number, number>>;
  /**
   * Precomputed (quality, aspectRatio) → per-image credits matrix. Used
   * by gpt-image-1.5.
   */
  qualityAspectMatrix?: Partial<Record<ImageQuality, Partial<Record<AspectRatio, number>>>>;
  /**
   * (fal-documented size bucket, quality) → credits matrix. For models
   * that expose free W×H (gpt-image-2): user dimensions are rounded up
   * to the nearest bucket by total pixel count, then the quality row
   * determines credits.
   */
  sizeQualityMatrix?: {
    buckets: Array<{
      maxPixels: number;
      credits: Record<ImageQuality, number>;
    }>;
  };
}

// Cost-side anchor: 1 credit ≡ $0.01 fal cost.
// Formula: credits = ceil2(fal_cost_usd × 100), where ceil2(x) =
// Math.ceil(x / 2) * 2 (rounds UP to the next even credit, minimum 2).
// User-facing GBP price comes from packages/shared/src/config/pricing.ts;
// see docs/pricing/payg-recommendation.md for the two-layer rate model.
//
// All numbers below are derived directly from fal's published per-call
// pricing — no markup is applied at this layer; margin lives entirely
// on the credit-package side.
export const PRICING_PROFILES: Record<PricingProfileId, PricingProfile> = {
  // nano-banana-2. fal cost per size: 0.5K=$0.06, 1K=$0.08, 2K=$0.12,
  // 3K=$0.14, 4K=$0.16.
  "image-basic": {
    id: "image-basic",
    baseCredits: 8, // 1K anchor (used when size not in matrix)
    roundingUnit: 2,
    sizeCreditsMatrix: { "0.5K": 6, "1K": 8, "2K": 12, "3K": 14, "4K": 16 },
  },
  // nano-banana-pro. fal cost per size: 1K=$0.15, 2K=$0.225, 3K=$0.26,
  // 4K=$0.30.
  "image-premium": {
    id: "image-premium",
    baseCredits: 16, // 1K anchor
    roundingUnit: 2,
    sizeCreditsMatrix: { "1K": 16, "2K": 24, "3K": 26, "4K": 30 },
  },
  // Flat-rate models: seedream-4.5 ($0.03), seedream-5-lite ($0.035),
  // flux-2-pro ($0.03). All land at 4 credits under ceil2(cost × 100).
  "image-flat": {
    id: "image-flat",
    baseCredits: 4,
    roundingUnit: 2,
  },
  // gpt-image-1.5: (quality, aspectRatio) matrix from fal per-image cost.
  // Source: https://fal.ai/models/fal-ai/gpt-image-1.5/llms.txt
  "image-matrix": {
    id: "image-matrix",
    baseCredits: 0, // unused
    roundingUnit: 2,
    qualityAspectMatrix: {
      // 1:1 1024²: low $0.009 / med $0.034 / high $0.133
      // 3:2 1536×1024: low $0.013 / med $0.050 / high $0.199
      // 2:3 1024×1536: low $0.013 / med $0.051 / high $0.200
      low: { "1:1": 2, "3:2": 2, "2:3": 2 },
      medium: { "1:1": 4, "3:2": 6, "2:3": 6 },
      high: { "1:1": 14, "3:2": 20, "2:3": 20 },
    },
  },
  // gpt-image-2: fal's official per-size/per-quality table
  // (https://fal.ai/models/openai/gpt-image-2). User picks free W×H; we
  // round up to nearest documented size bucket by total pixel count.
  "image-gpt2": {
    id: "image-gpt2",
    baseCredits: 0, // unused
    roundingUnit: 2,
    sizeQualityMatrix: {
      buckets: [
        // 1024×768 = 786,432 px. fal: $0.01/$0.04/$0.15
        { maxPixels: 786_432, credits: { low: 2, medium: 4, high: 16 } },
        // 1024×1024 = 1,048,576 px. fal: $0.01/$0.06/$0.22
        { maxPixels: 1_048_576, credits: { low: 2, medium: 6, high: 22 } },
        // 1024×1536 = 1,572,864 px. fal: $0.01/$0.05/$0.17
        { maxPixels: 1_572_864, credits: { low: 2, medium: 6, high: 18 } },
        // 1920×1080 = 2,073,600 px. fal: $0.01/$0.04/$0.16
        { maxPixels: 2_073_600, credits: { low: 2, medium: 4, high: 16 } },
        // 2560×1440 = 3,686,400 px. fal: $0.01/$0.06/$0.23
        { maxPixels: 3_686_400, credits: { low: 2, medium: 6, high: 24 } },
        // 3840×2160 = 8,294,400 px. fal: $0.02/$0.11/$0.41
        { maxPixels: 8_294_400, credits: { low: 2, medium: 12, high: 42 } },
      ],
    },
  },
  // veo-3.1-fast ($0.10/s). Per-duration credits = ceil2(cost × 100).
  // DEPRECATED: Vertex provider is currently disabled in all environments
  // and fal does not proxy veo. These rows stay so credits show up
  // correctly if Vertex is ever re-enabled.
  "video-fast": {
    id: "video-fast",
    baseCredits: 10, // per-second anchor ($0.10 → 10 credits)
    roundingUnit: 2,
    durationCreditsMatrix: { 4: 40, 5: 50, 6: 60, 7: 70, 8: 80 },
  },
  // kling-v3-pro ($0.112/s) on fal.
  "video-kling": {
    id: "video-kling",
    baseCredits: 12, // per-second anchor (ceil2($0.112 × 100) = 12)
    roundingUnit: 2,
    // ceil2($0.112 × seconds × 100):
    // 3=34, 4=46, 5=56, 6=68, 7=80, 8=90, 9=102, 10=112,
    // 11=124, 12=136, 13=146, 14=158, 15=168
    durationCreditsMatrix: {
      3: 34,
      4: 46,
      5: 56,
      6: 68,
      7: 80,
      8: 90,
      9: 102,
      10: 112,
      11: 124,
      12: 136,
      13: 146,
      14: 158,
      15: 168,
    },
  },
  // veo-3.1 full ($0.20/s). DEPRECATED — see video-fast above.
  "video-veo": {
    id: "video-veo",
    baseCredits: 20, // per-second anchor ($0.20 → 20 credits)
    roundingUnit: 2,
    durationCreditsMatrix: { 4: 80, 5: 100, 6: 120, 7: 140, 8: 160 },
  },
  // seedance-v1.5-pro ($0.052/s) on fal.
  "video-seedance": {
    id: "video-seedance",
    baseCredits: 6, // per-second anchor (ceil2($0.052 × 100) = 6)
    roundingUnit: 2,
    // ceil2($0.052 × seconds × 100):
    // 4=22, 5=26, 6=32, 7=38, 8=42, 9=48, 10=52, 11=58, 12=64
    durationCreditsMatrix: {
      4: 22,
      5: 26,
      6: 32,
      7: 38,
      8: 42,
      9: 48,
      10: 52,
      11: 58,
      12: 64,
    },
  },
  // seedance-2.0 on fal. fal documents 720p T2V at $0.3034/s and I2V/R2V
  // at $0.3024/s; use the higher T2V anchor because the UI model can run
  // all three modes. 480p/1080p scale by pixel count relative to 720p.
  "video-seedance-2": {
    id: "video-seedance-2",
    baseCredits: 32,
    roundingUnit: 2,
    resolutionDurationCreditsMatrix: {
      "480p": {
        4: 54,
        5: 68,
        6: 82,
        7: 96,
        8: 108,
        9: 122,
        10: 136,
        11: 150,
        12: 162,
        13: 176,
        14: 190,
        15: 204,
      },
      "720p": {
        4: 122,
        5: 152,
        6: 184,
        7: 214,
        8: 244,
        9: 274,
        10: 304,
        11: 334,
        12: 366,
        13: 396,
        14: 426,
        15: 456,
      },
      "1080p": {
        4: 274,
        5: 342,
        6: 410,
        7: 478,
        8: 548,
        9: 616,
        10: 684,
        11: 752,
        12: 820,
        13: 888,
        14: 956,
        15: 1024,
      },
    },
  },
  // seedance-2.0-fast on fal. 720p is $0.2419/s; 480p scales by pixel count.
  "video-seedance-2-fast": {
    id: "video-seedance-2-fast",
    baseCredits: 26,
    roundingUnit: 2,
    resolutionDurationCreditsMatrix: {
      "480p": {
        4: 44,
        5: 54,
        6: 66,
        7: 76,
        8: 88,
        9: 98,
        10: 108,
        11: 120,
        12: 130,
        13: 140,
        14: 152,
        15: 162,
      },
      "720p": {
        4: 98,
        5: 122,
        6: 146,
        7: 170,
        8: 194,
        9: 218,
        10: 242,
        11: 268,
        12: 292,
        13: 316,
        14: 340,
        15: 364,
      },
      "1080p": {},
    },
  },
  "video-happy-horse": {
    id: "video-happy-horse",
    baseCredits: 28, // 1080p per-second fallback anchor
    roundingUnit: 2,
    resolutionDurationCreditsMatrix: {
      "720p": {
        3: 42,
        4: 56,
        5: 70,
        6: 84,
        7: 98,
        8: 112,
        9: 126,
        10: 140,
        11: 154,
        12: 168,
        13: 182,
        14: 196,
        15: 210,
      },
      "1080p": {
        3: 84,
        4: 112,
        5: 140,
        6: 168,
        7: 196,
        8: 224,
        9: 252,
        10: 280,
        11: 308,
        12: 336,
        13: 364,
        14: 392,
        15: 420,
      },
    },
  },
  "video-edit-happy-horse": {
    id: "video-edit-happy-horse",
    baseCredits: 56, // 1080p per-second fallback anchor
    roundingUnit: 2,
    resolutionDurationCreditsMatrix: {
      "720p": {
        3: 84,
        4: 112,
        5: 140,
        6: 168,
        7: 196,
        8: 224,
        9: 252,
        10: 280,
        11: 308,
        12: 336,
        13: 364,
        14: 392,
        15: 420,
      },
      "1080p": {
        3: 168,
        4: 224,
        5: 280,
        6: 336,
        7: 392,
        8: 448,
        9: 504,
        10: 560,
        11: 616,
        12: 672,
        13: 728,
        14: 784,
        15: 840,
      },
    },
  },
  // Inpaint (nano-banana-2 edit, fal $0.08).
  "image-edit": {
    id: "image-edit",
    baseCredits: 8,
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
    baseCredits: 2,
    roundingUnit: 2,
  },
};

export function getPricingProfile(profileId: PricingProfileId): PricingProfile {
  return PRICING_PROFILES[profileId];
}
