import type { AIModel, VideoModel } from "../schemas/ai-image";
import type { PricingProfileId } from "./pricing-profiles";

export interface ModelPricingBinding {
  profileId: PricingProfileId;
  creditsOverride?: number;
}

export const IMAGE_MODEL_PRICING_MAP: Record<AIModel, ModelPricingBinding> = {
  "nano-banana-2": { profileId: "image-basic" },
  "gemini-3-pro-image-preview": { profileId: "image-premium" },
  "seedream-4.5": { profileId: "image-premium", creditsOverride: 80 },
};

export const VIDEO_MODEL_PRICING_MAP: Record<VideoModel, ModelPricingBinding> = {
  "veo-3.1-fast-generate-preview": { profileId: "video-basic" },
  "veo-3.1-generate-preview": { profileId: "video-premium", creditsOverride: 400 },
  "kling-v3-pro": { profileId: "video-premium" },
  "seedance-v1.5-pro": { profileId: "video-premium", creditsOverride: 250 },
};
