import type { AIModel, VideoModel } from "../schemas/ai-image";
import type { PricingProfileId } from "./pricing-profiles";
import { SEEDANCE_2_5_PRICING_BINDINGS } from "./seedance-2-5";

export interface ModelPricingBinding {
  profileId: PricingProfileId;
  microUsdOverride?: number;
}

// This file maps
// modelId → profileId. microUsdOverride is rarely needed: each model either
// has its own profile (video) or shares a flat profile (cheap image models).
export const IMAGE_MODEL_PRICING_MAP: Partial<Record<AIModel, ModelPricingBinding>> = {
  // Nano Banana 3: 1K/2K/4K/8K tiers on APIMart.
  "nano-banana-3": { profileId: "image-nano3" },
  // Nano Banana 2: 0.5K/1K/2K/3K/4K tiers.
  "nano-banana-2": { profileId: "image-basic" },
  "nano-banana-2.1": { profileId: "image-nano21" },
  // Nano Banana Pro: 1K/2K/3K/4K tiers.
  "nano-banana-pro": { profileId: "image-premium" },
  "seedream-4.5": { profileId: "image-seedream-45" },
  "seedream-5-lite": { profileId: "image-seedream-lite" },
  "seedream-5-pro": { profileId: "image-seedream-pro" },
  "seedream-5.5": { profileId: "image-seedream-55" },
  "kling-v4-image": { profileId: "image-kling-v4" },
  "flux-2-pro": { profileId: "image-flat" },
  "flux-3-image": { profileId: "image-flux3" },
  "muse-image-2": { profileId: "image-muse-image-2" },
  "flux-3.1-image": { profileId: "image-flux-3.1-image" },
  "flux-3.1-image-fast": { profileId: "image-flux-3.1-image-fast" },
  "flux-3-image-klein": { profileId: "image-flux3-klein" },
  "ideogram-4.5": { profileId: "image-ideogram" },
  // GPT Image 1.5: see image-matrix profile.
  "gpt-image-1.5": { profileId: "image-matrix" },
  // GPT Image 2: see image-gpt2 profile.
  "gpt-image-2.5-flare": { profileId: "image-gpt25" },
  "gpt-image-2.5-sunburst": { profileId: "image-gpt25" },
  // GPT Image 2.6 uses the same OpenAI token prices as 2.5
  // ($5/1M text in, $10/1M text out, $8/1M image in, $30/1M image out), so the
  // reviewed gpt25 output-token formula applies unchanged.
  "gpt-image-2.6-flare": { profileId: "image-gpt25" },
  "gpt-image-2.6-sunburst": { profileId: "image-gpt25" },
  "gpt-image-2": { profileId: "image-gpt2" },
  "midjourney-v8.2": { profileId: "image-midjourney" },
  "midjourney-v8.1": { profileId: "image-midjourney" },
  "midjourney-v7": { profileId: "image-midjourney" },
  "kling-v4-long-image": { profileId: "image-kling-long" },
};

export const VIDEO_MODEL_PRICING_MAP: Partial<Record<VideoModel, ModelPricingBinding>> = {
  "veo-3.1-fast-generate-preview": { profileId: "video-fast" },
  // Veo 3.1: $0.20/s (audio off).
  "veo-3.1-generate-preview": { profileId: "video-veo" },
  // Kling v3 Pro: $0.112/s (audio off).
  "kling-v4.5-preview": { profileId: "video-kling-45" },
  "kling-v3-pro": { profileId: "video-kling" },
  "seedance-v1.5-pro": { profileId: "video-seedance" },
  "seedance-2.6": { profileId: "video-seedance-2-6" },
  "pixverse-v7": { profileId: "video-pixverse-v7" },
  "seedance-2.6-flash": { profileId: "video-seedance-2-6-flash" },
  "seedance-2.0": { profileId: "video-seedance-2" },
  ...SEEDANCE_2_5_PRICING_BINDINGS,
  "seedance-2.0-fast": { profileId: "video-seedance-2-fast" },
  "happy-horse": { profileId: "video-happy-horse" },
  "minimax-h3": { profileId: "video-minimax-h3" },
  "grok-imagine-video-1.5": { profileId: "video-grok-imagine-1-5" },
  // APIMart Gold list. References and generate_audio do not change the rate.
  "magi-2": { profileId: "video-magi-2" },
  // APIMart HappyWan Standard: 480p $0.05/s, 720p $0.10/s, 1080p $0.20/s (output + input video s).
  happywan: { profileId: "video-happywan" },
  // APIMart HappyWan Prime: 480p $0.068/s, 720p $0.14/s, 1080p $0.28/s (+ 0.6x input video s).
  "happywan-prime": { profileId: "video-happywan-prime" },
  "muse-video-2": { profileId: "video-muse-video-2" },
  "muse-video-2-fast": { profileId: "video-muse-video-2-fast" },
};
