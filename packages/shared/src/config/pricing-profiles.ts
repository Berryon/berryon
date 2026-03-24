import type { ImageSize } from "../schemas/ai-image";

export type PricingProfileId =
  | "image-basic"
  | "image-premium"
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

export const PRICING_PROFILES: Record<PricingProfileId, PricingProfile> = {
  "image-basic": {
    id: "image-basic",
    baseCredits: 50,
    roundingUnit: 10,
    sizeMultipliers: { "0.5K": 0.75, "1K": 1, "2K": 1.5, "4K": 2 },
  },
  "image-premium": {
    id: "image-premium",
    baseCredits: 100,
    roundingUnit: 10,
    sizeMultipliers: { "1K": 1, "2K": 1, "4K": 1.8 },
  },
  "video-basic": {
    id: "video-basic",
    baseCredits: 200,
    roundingUnit: 10,
    durationMultipliers: { 4: 1, 5: 1, 6: 1.5, 8: 2 },
  },
  "video-premium": {
    id: "video-premium",
    baseCredits: 300,
    roundingUnit: 10,
    durationMultipliers: {
      3: 1,
      4: 1,
      5: 1,
      6: 1,
      7: 1,
      8: 1,
      9: 1,
      10: 1,
      11: 1,
      12: 1,
      13: 1,
      14: 1,
      15: 1,
    },
  },
  "image-edit": {
    id: "image-edit",
    baseCredits: 60,
    roundingUnit: 10,
  },
  "image-upscale": {
    id: "image-upscale",
    baseCredits: 30,
    roundingUnit: 10,
  },
};

export function getPricingProfile(profileId: PricingProfileId): PricingProfile {
  return PRICING_PROFILES[profileId];
}
