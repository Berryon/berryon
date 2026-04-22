import type { AspectRatio, ImageQuality, ImageSize } from "../schemas/ai-image";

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

// Credit rate: $0.02079/credit (Starter baseline; 1 credit ≈ $0.021).
// Pricing strategy: markup 60% (cost × 1.6) — user price ≈ 1.6 × fal cost.
// Credits per unit = ceil( cost × 1.6 / 0.02079 / 2 ) × 2 → all prices
// are even. Small-cost models hit the natural floor of 2 credits.
export const PRICING_PROFILES: Record<PricingProfileId, PricingProfile> = {
  // nano-banana-2. fal cost per size: 0.5K=$0.06, 1K=$0.08, 2K=$0.12,
  // 3K=$0.14, 4K=$0.16.
  "image-basic": {
    id: "image-basic",
    baseCredits: 8, // 1K anchor (used when size not in matrix)
    roundingUnit: 2,
    sizeCreditsMatrix: { "0.5K": 6, "1K": 8, "2K": 10, "3K": 12, "4K": 14 },
  },
  // nano-banana-pro. fal cost per size: 1K=$0.15, 2K=$0.225, 3K=$0.26,
  // 4K=$0.30.
  "image-premium": {
    id: "image-premium",
    baseCredits: 12, // 1K anchor
    roundingUnit: 2,
    sizeCreditsMatrix: { "1K": 12, "2K": 18, "3K": 20, "4K": 24 },
  },
  // Flat-rate models: seedream-4.5 ($0.03), seedream-5-lite ($0.035),
  // flux-2-pro ($0.03). All land at 4 credits under markup 1.6 ceil-to-2.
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
      medium: { "1:1": 4, "3:2": 4, "2:3": 4 },
      high: { "1:1": 12, "3:2": 16, "2:3": 16 },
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
        { maxPixels: 786_432, credits: { low: 2, medium: 4, high: 12 } },
        // 1024×1024 = 1,048,576 px. fal: $0.01/$0.06/$0.22
        { maxPixels: 1_048_576, credits: { low: 2, medium: 6, high: 18 } },
        // 1024×1536 = 1,572,864 px. fal: $0.01/$0.05/$0.17
        { maxPixels: 1_572_864, credits: { low: 2, medium: 4, high: 14 } },
        // 1920×1080 = 2,073,600 px. fal: $0.01/$0.04/$0.16
        { maxPixels: 2_073_600, credits: { low: 2, medium: 4, high: 14 } },
        // 2560×1440 = 3,686,400 px. fal: $0.01/$0.06/$0.23
        { maxPixels: 3_686_400, credits: { low: 2, medium: 6, high: 18 } },
        // 3840×2160 = 8,294,400 px. fal: $0.02/$0.11/$0.41
        { maxPixels: 8_294_400, credits: { low: 2, medium: 10, high: 32 } },
      ],
    },
  },
  // veo-3.1-fast ($0.10/s). Per-duration credits after markup 1.6 ceil-to-2.
  "video-fast": {
    id: "video-fast",
    baseCredits: 8,
    roundingUnit: 2,
    durationCreditsMatrix: { 4: 32, 5: 40, 6: 48, 7: 54, 8: 62 },
  },
  // kling-v3-pro ($0.112/s).
  "video-kling": {
    id: "video-kling",
    baseCredits: 9,
    roundingUnit: 2,
    durationCreditsMatrix: {
      3: 28,
      4: 36,
      5: 44,
      6: 52,
      7: 62,
      8: 70,
      9: 78,
      10: 88,
      11: 96,
      12: 104,
      13: 114,
      14: 122,
      15: 130,
    },
  },
  // veo-3.1 full ($0.20/s).
  "video-veo": {
    id: "video-veo",
    baseCredits: 16,
    roundingUnit: 2,
    durationCreditsMatrix: { 4: 62, 5: 78, 6: 92, 7: 108, 8: 124 },
  },
  // seedance ($0.052/s).
  "video-seedance": {
    id: "video-seedance",
    baseCredits: 4,
    roundingUnit: 2,
    durationCreditsMatrix: {
      4: 16,
      5: 22,
      6: 24,
      7: 30,
      8: 34,
      9: 38,
      10: 40,
      11: 46,
      12: 48,
    },
  },
  // Inpaint (nano-banana-2 edit, fal $0.08).
  "image-edit": {
    id: "image-edit",
    baseCredits: 8,
    roundingUnit: 2,
  },
  // Upscale (currently disabled — Vertex only).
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
