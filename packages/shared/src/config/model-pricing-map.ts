import type { AIModel, VideoModel } from "../schemas/ai-image";
import type { PricingProfileId } from "./pricing-profiles";

export interface ModelPricingBinding {
  profileId: PricingProfileId;
  creditsOverride?: number;
}

export const IMAGE_MODEL_PRICING_MAP: Record<AIModel, ModelPricingBinding> = {
  // fal.ai: fal-ai/nano-banana-2 — $0.08/image (1K), 2x for 4K, 1.5x for 2K, 0.75x for 0.5K
  "nano-banana-2": { profileId: "image-basic" },
  // fal.ai: fal-ai/nano-banana-pro — $0.15/image (1K), 2x for 4K. Internal alias: nano-banana-pro
  "nano-banana-pro": { profileId: "image-premium" },
  // fal.ai: fal-ai/bytedance/seedream/v4/text-to-image — $0.03/image (flat, no resolution multiplier documented)
  // At 60% margin → $0.075/img → 5 credits (override from image-premium base of 20)
  "seedream-4.5": { profileId: "image-premium", creditsOverride: 5 },
  // fal.ai: fal-ai/bytedance/seedream/v5/lite — $0.035/image (flat, no resolution multiplier)
  // At 60% margin → $0.0875/img → ~4.2 credits → round to 5
  "seedream-5-lite": { profileId: "image-flat", creditsOverride: 5 },
  // fal.ai: fal-ai/flux-2-pro — $0.03 first MP + $0.015/extra MP
  // 1K (~1MP) = $0.03, At 60% margin → $0.075 → ~3.6 credits → round to 5
  "flux-2-pro": { profileId: "image-premium", creditsOverride: 5 },
  // fal.ai: fal-ai/gpt-image-1.5 — priced by (quality, image_size). See
  // pricing-profiles.ts "image-matrix" for the matrix. No creditsOverride —
  // the matrix itself is authoritative.
  "gpt-image-1.5": { profileId: "image-matrix" },
  // fal.ai: openai/gpt-image-2 — priced by (quality, total pixels) via the
  // image-gpt2 pixel-bucket profile. See pricing-profiles.ts for derivation.
  "gpt-image-2": { profileId: "image-gpt2" },
};

export const VIDEO_MODEL_PRICING_MAP: Record<VideoModel, ModelPricingBinding> = {
  // fal.ai: fal-ai/veo3/fast — $0.10/s (audio off), $0.15/s (audio on)
  "veo-3.1-fast-generate-preview": { profileId: "video-basic" },
  // fal.ai: fal-ai/veo3 — $0.20/s (audio off), $0.40/s (audio on)
  // At 60% margin → $0.50/s → 25 credits/s. Override is per-second; multiplied
  // by duration via video-premium durationMultipliers (e.g. 5s = 125, 8s = 200).
  "veo-3.1-generate-preview": { profileId: "video-premium", creditsOverride: 25 },
  // fal.ai: fal-ai/kling-video/v3/pro — $0.112/s (audio off)
  // At 60% margin → $0.28/s → ~14 credits/s. No override — uses video-premium
  // baseCredits (14/s) × durationMultiplier.
  "kling-v3-pro": { profileId: "video-premium" },
  // fal.ai: fal-ai/bytedance/seedance/v1.5/pro — ~$0.052/s (~$0.26 per 5s with audio)
  // At 60% margin → $0.13/s → ~8 credits/s (per-second override).
  "seedance-v1.5-pro": { profileId: "video-premium", creditsOverride: 8 },
};
