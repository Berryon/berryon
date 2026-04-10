import type { ImageSize } from "../schemas/ai-image";

export type PricingProfileId =
  | "image-basic"
  | "image-premium"
  | "image-flat"
  | "video-basic"
  | "video-premium"
  | "image-edit"
  | "image-upscale";

export interface PricingProfile {
  id: PricingProfileId;
  baseCredits: number;
  roundingUnit?: number;
  sizeMultipliers?: Partial<Record<ImageSize, number>>;
  durationMultipliers?: Partial<Record<number, number>>;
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
};

export function getPricingProfile(profileId: PricingProfileId): PricingProfile {
  return PRICING_PROFILES[profileId];
}
