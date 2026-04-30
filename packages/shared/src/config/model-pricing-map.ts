import type { AIModel, VideoModel } from "../schemas/ai-image";
import type { PricingProfileId } from "./pricing-profiles";

export interface ModelPricingBinding {
  profileId: PricingProfileId;
  creditsOverride?: number;
}

// All user-facing pricing formulas live in pricing-profiles.ts. This
// file only maps modelId → profileId. Under markup 1.6 with per-size/
// per-duration matrices, creditsOverride is rarely needed — each model
// either has its own profile (video) or shares a flat profile (cheap
// image models).
export const IMAGE_MODEL_PRICING_MAP: Record<AIModel, ModelPricingBinding> = {
  // fal.ai/nano-banana-2: $0.06/$0.08/$0.12/$0.14/$0.16 per 0.5K–4K.
  "nano-banana-2": { profileId: "image-basic" },
  // fal.ai/nano-banana-pro: $0.15/$0.225/$0.26/$0.30 per 1K–4K.
  "nano-banana-pro": { profileId: "image-premium" },
  // fal.ai/bytedance/seedream/v4: $0.03 flat.
  "seedream-4.5": { profileId: "image-flat" },
  // fal.ai/bytedance/seedream/v5/lite: $0.035 flat.
  "seedream-5-lite": { profileId: "image-flat" },
  // fal.ai/flux-2-pro: $0.03 first MP + $0.015/extra MP. 1K lands at flat rate.
  "flux-2-pro": { profileId: "image-flat" },
  // fal.ai/gpt-image-1.5: see image-matrix profile.
  "gpt-image-1.5": { profileId: "image-matrix" },
  // fal.ai/openai/gpt-image-2: see image-gpt2 profile.
  "gpt-image-2": { profileId: "image-gpt2" },
};

export const VIDEO_MODEL_PRICING_MAP: Record<VideoModel, ModelPricingBinding> = {
  // fal.ai/veo3/fast: $0.10/s (audio off).
  "veo-3.1-fast-generate-preview": { profileId: "video-fast" },
  // fal.ai/veo3: $0.20/s (audio off).
  "veo-3.1-generate-preview": { profileId: "video-veo" },
  // fal.ai/kling-video/v3/pro: $0.112/s (audio off).
  "kling-v3-pro": { profileId: "video-kling" },
  // fal.ai/bytedance/seedance/v1.5/pro: ~$0.052/s.
  "seedance-v1.5-pro": { profileId: "video-seedance" },
  // fal.ai/bytedance/seedance-2.0: 720p T2V $0.3034/s.
  "seedance-2.0": { profileId: "video-seedance-2" },
  // fal.ai/bytedance/seedance-2.0/fast: 720p $0.2419/s.
  "seedance-2.0-fast": { profileId: "video-seedance-2-fast" },
  "happy-horse": { profileId: "video-happy-horse" },
};
