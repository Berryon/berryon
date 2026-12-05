import type { AIModel, VideoModel } from "../schemas/ai-image";
import type { PricingProfileId } from "./pricing-profiles";

export interface ModelPricingBinding {
  profileId: PricingProfileId;
  creditsOverride?: number;
}

// All user-facing pricing formulas live in pricing-profiles.ts. This
// file only maps modelId → profileId. The shared cost-to-credits usage
// rate is applied inside pricing profiles, so creditsOverride is rarely
// needed — each model either has its own profile (video) or shares a flat
// profile (cheap image models).
export const IMAGE_MODEL_PRICING_MAP: Record<AIModel, ModelPricingBinding> = {
  // Historical Nano Banana 2 credit profile: 0.5K/1K/2K/3K/4K tiers.
  "nano-banana-2": { profileId: "image-basic" },
  "nano-banana-2.1": { profileId: "image-nano21" },
  // Historical Nano Banana Pro credit profile: 1K/2K/3K/4K tiers.
  "nano-banana-pro": { profileId: "image-premium" },
  // Stable flat-rate image profile for lower-cost image models.
  "seedream-4.5": { profileId: "image-flat" },
  "seedream-5-lite": { profileId: "image-seedream-lite" },
  "seedream-5-pro": { profileId: "image-seedream-pro" },
  "seedream-5.5": { profileId: "image-seedream-55" },
  "kling-v4-image": { profileId: "image-kling-v4" },
  "flux-2-pro": { profileId: "image-flat" },
  "flux-3-image": { profileId: "image-flux3" },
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

export const VIDEO_MODEL_PRICING_MAP: Record<VideoModel, ModelPricingBinding> = {
  // Historical Veo fast credit profile: $0.10/s (audio off).
  "veo-3.1-fast-generate-preview": { profileId: "video-fast" },
  // Historical Veo full credit profile: $0.20/s (audio off).
  "veo-3.1-generate-preview": { profileId: "video-veo" },
  // Historical Kling v3 Pro credit profile: $0.112/s (audio off).
  "kling-v3-pro": { profileId: "video-kling" },
  // Historical Seedance 1.5 Pro credit profile: ~$0.052/s.
  "seedance-v1.5-pro": { profileId: "video-seedance" },
  // Historical Seedance 2.0 credit profile: 720p T2V $0.3034/s.
  "seedance-2.0": { profileId: "video-seedance-2" },
  "seedance-2.5": { profileId: "video-seedance-2-5" },
  // APIMart Gold list quote. See the profile comment for the unmeasured cost.
  "seedance-2-5-flash": { profileId: "video-seedance-2-5-flash" },
  // Historical Seedance 2.0 Fast credit profile: 720p $0.2419/s.
  "seedance-2.0-fast": { profileId: "video-seedance-2-fast" },
  "happy-horse": { profileId: "video-happy-horse" },
  "minimax-h3": { profileId: "video-minimax-h3" },
  "grok-imagine-video-1.5": { profileId: "video-grok-imagine-1-5" },
  // APIMart Gold list. References and generate_audio do not change the rate.
  "magi-2": { profileId: "video-magi-2" },
};
