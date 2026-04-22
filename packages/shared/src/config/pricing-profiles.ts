import type { AspectRatio, ImageQuality, ImageSize } from "../schemas/ai-image";

export type PricingProfileId =
  | "image-basic"
  | "image-premium"
  | "image-flat"
  | "image-matrix"
  | "image-gpt2"
  | "video-basic"
  | "video-premium"
  | "image-edit"
  | "image-upscale"
  | "background-remove";

export interface PricingProfile {
  id: PricingProfileId;
  baseCredits: number;
  roundingUnit?: number;
  sizeMultipliers?: Partial<Record<ImageSize, number>>;
  durationMultipliers?: Partial<Record<number, number>>;
  /**
   * Precomputed (quality, aspectRatio) → per-image credits matrix. When
   * present, quoteImageCredits uses this directly and ignores baseCredits +
   * sizeMultipliers. Values are already rounded to roundingUnit.
   */
  qualityAspectMatrix?: Partial<Record<ImageQuality, Partial<Record<AspectRatio, number>>>>;
  /**
   * Pixel-bucket pricing. When present, quoteImageCredits uses:
   *   creditsPerImage = ceil(qualityBase[quality] × pixelMultiplier(w*h))
   * Buckets are ordered ascending — the first bucket whose maxPixels >= w*h
   * wins. Ignores baseCredits / sizeMultipliers / qualityAspectMatrix.
   * Used by gpt-image-2.
   */
  pixelBucketPricing?: {
    qualityBase: Record<ImageQuality, number>;
    buckets: Array<{ maxPixels: number; multiplier: number }>;
  };
}

// Credit rate: $0.02079/credit (Starter baseline, 1 credit ≈ $0.021)
// Target margin: 60%. Formula: user_price = supplier_cost / (1 - 0.6) = cost × 2.5
// Credits = user_price / credit_rate
export const PRICING_PROFILES: Record<PricingProfileId, PricingProfile> = {
  // fal cost: $0.08/img (1K). At 60% margin → $0.20/img → 10 credits
  // Size multipliers mirror fal.ai's actual billing: 0.5K=0.75x, 2K=1.5x, 4K=2x
  "image-basic": {
    id: "image-basic",
    baseCredits: 10,
    roundingUnit: 5,
    sizeMultipliers: { "0.5K": 0.75, "1K": 1, "2K": 1.5, "3K": 1.75, "4K": 2 },
  },
  // fal cost: nano-banana-pro $0.15/img (1K), 4K=2x. At 60% margin → $0.375/img → 20 credits
  // seedream-v4 overrides to 5 credits ($0.03 cost → $0.075 → ~5 credits)
  "image-premium": {
    id: "image-premium",
    baseCredits: 20,
    roundingUnit: 5,
    sizeMultipliers: { "1K": 1, "2K": 1.5, "3K": 1.75, "4K": 2 },
  },
  // fal cost: veo3-fast $0.10/s. At 60% margin → $0.25/s → ~15 credits/s
  // durationMultipliers are per-second counts relative to baseCredits of 1s
  "video-basic": {
    id: "video-basic",
    baseCredits: 15,
    roundingUnit: 5,
    durationMultipliers: { 4: 4, 5: 5, 6: 6, 7: 7, 8: 8 },
  },
  // fal cost: kling-v3-pro $0.112/s. At 60% margin → $0.28/s → ~14 credits/s
  // veo3 and seedance use creditsOverride and bypass baseCredits entirely
  "video-premium": {
    id: "video-premium",
    baseCredits: 14,
    roundingUnit: 5,
    durationMultipliers: {
      4: 4,
      5: 5,
      6: 6,
      7: 7,
      8: 8,
      9: 9,
      10: 10,
      11: 11,
      12: 12,
      13: 13,
      14: 14,
      15: 15,
    },
  },
  // gpt-image-1.5: cost depends on (quality, image_size). We flatten to a 2D
  // (quality, aspectRatio) matrix since gpt-image has a fixed 1K resolution.
  // fal per-image cost → × 2.5 (60% margin) → / 0.021 /credit → round to 5.
  // Token costs (~$0.005–0.010 per 1K tokens) are ignored: negligible vs.
  // per-image cost in high tier, and fal does not report usage.
  // Source: https://fal.ai/models/fal-ai/gpt-image-1.5/llms.txt
  "image-matrix": {
    id: "image-matrix",
    baseCredits: 0, // unused — matrix is authoritative
    roundingUnit: 5,
    qualityAspectMatrix: {
      low: { "1:1": 5, "3:2": 5, "2:3": 5 },
      medium: { "1:1": 5, "3:2": 10, "2:3": 10 },
      high: { "1:1": 20, "3:2": 25, "2:3": 25 },
    },
  },
  // gpt-image-2: pixel-bucket pricing. Buckets tuned from gpt-image-1.5 matrix
  // (same model family) scaled by pixel count. fal docs only give token
  // pricing for gpt-image-2, so this is an approximation — revisit after
  // production data. Source: https://fal.ai/models/openai/gpt-image-2/llms.txt
  "image-gpt2": {
    id: "image-gpt2",
    baseCredits: 0, // unused
    roundingUnit: 1, // pixel pricing rounds via Math.ceil in quote-credits
    pixelBucketPricing: {
      qualityBase: { low: 5, medium: 5, high: 20 },
      buckets: [
        { maxPixels: 1_258_291, multiplier: 1.0 }, // ~1.2M: 1:1, 4:3, 3:4
        { maxPixels: 2_457_600, multiplier: 1.5 }, // ~2.4M: 16:9, 9:16, 3:2, 2:3
        { maxPixels: 4_915_200, multiplier: 2.0 }, // ~4.8M
        { maxPixels: 8_294_400, multiplier: 2.5 }, // fal cap
      ],
    },
  },
  // Flat-rate image models — no resolution multiplier (e.g., seedream-5-lite $0.035 flat)
  "image-flat": {
    id: "image-flat",
    baseCredits: 5,
    roundingUnit: 5,
  },
  // inpaint: roughly comparable to image-basic cost
  "image-edit": {
    id: "image-edit",
    baseCredits: 10,
    roundingUnit: 5,
  },
  // upscale: lighter compute than generation
  "image-upscale": {
    id: "image-upscale",
    baseCredits: 5,
    roundingUnit: 5,
  },
  // background removal (fal Bria RMBG 2.0): $0.018/call. At $0.02079/credit
  // and 60% target margin: 0.018 * 2.5 / 0.02079 ≈ 2.16 → 2 credits.
  // roundingUnit:1 is deliberately lower than the default 5 so low-cost
  // micro-operations can land on a 1-3 credit price point. Pricing
  // heuristic: use roundingUnit:1 when intended user price <= 3 credits.
  "background-remove": {
    id: "background-remove",
    baseCredits: 2,
    roundingUnit: 1,
  },
};

export function getPricingProfile(profileId: PricingProfileId): PricingProfile {
  return PRICING_PROFILES[profileId];
}
