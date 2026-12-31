import {
  type AIProvider,
  ANGLE_MODEL_ID,
  isCatalogVideoModelId,
  MUSE_VIDEO_2_FAST_MODEL_ID,
  MUSE_VIDEO_2_MODEL_ID,
  type PricingTariffSnapshot,
  SEEDANCE_2_5_WORKFLOW_VIDEO_MODELS,
  type VideoModel,
} from "@repo/shared";
import { getValidatedCatalogVideoModel } from "./catalog-video-model";

const APIMART_IMAGE_MODELS = [
  "nano-banana-3",
  "nano-banana-2",
  "nano-banana-pro",
  "seedream-5-lite",
  "seedream-5-pro",
  "seedream-5.5",
  "kling-v4-image",
  "flux-2-pro",
  "muse-image-2",
  "flux-3.1-image",
  "flux-3.1-image-fast",
  "flux-3-image-klein",
  "gpt-image-1.5",
  "gpt-image-2",
  "gpt-image-2.5-flare",
  "gpt-image-2.5-sunburst",
  "gpt-image-2.6-flare",
  "gpt-image-2.6-sunburst",
  "kling-v4-long-image",
] as const;

const APIMART_MIDJOURNEY_MODELS = ["midjourney-v8.2", "midjourney-v8.1", "midjourney-v7"] as const;

// Keep this as an explicit reviewed capability list. The shared model registry
// describes provider ownership, but does not by itself prove that the
// Cloudflare provider adapter supports every future APIMart model.
const APIMART_VIDEO_MODELS = [
  "veo-3.1-generate-preview",
  "veo-3.1-fast-generate-preview",
  "kling-v4.5-preview",
  "kling-v3-pro",
  "seedance-v1.5-pro",
  "seedance-2.6",
  "pixverse-v7",
  "seedance-2.6-flash",
  "seedance-2.0",
  ...SEEDANCE_2_5_WORKFLOW_VIDEO_MODELS,
  "seedance-2.0-fast",
  "happy-horse",
  "minimax-h3",
  "grok-imagine-video-1.5",
  "magi-2",
  "happywan",
  "happywan-prime",
  MUSE_VIDEO_2_MODEL_ID,
] as const satisfies readonly VideoModel[];

const APIMART_VIDEO_EDIT_MODELS = [
  "happy-horse",
  "happywan",
] as const satisfies readonly VideoModel[];

const apimartImageModels = new Set<string>(APIMART_IMAGE_MODELS);
const apimartMidjourneyModels = new Set<string>(APIMART_MIDJOURNEY_MODELS);
const apimartVideoModels = new Set<VideoModel>(APIMART_VIDEO_MODELS);
const apimartVideoEditModels = new Set<VideoModel>(APIMART_VIDEO_EDIT_MODELS);

function capabilityKey(operation: string, provider: AIProvider, providerModel: string): string {
  return `${operation}:${provider}:${providerModel}`;
}

export const WORKFLOW_CAPABILITY_KEYS = [
  capabilityKey("generate", "fal", "nano-banana-2"),
  capabilityKey("generate", "fal", "nano-banana-2.1"),
  capabilityKey("generate", "fal", "seedream-4.5"),
  capabilityKey("generate", "fal", "ideogram-4.5"),
  capabilityKey("generate", "fal", "flux-3-image"),
  ...APIMART_IMAGE_MODELS.map((model) => capabilityKey("generate", "apimart", model)),
  ...APIMART_MIDJOURNEY_MODELS.map((model) => capabilityKey("generate", "apimart", model)),
  capabilityKey("upscale", "fal", "fal-ai/seedvr/upscale/image"),
  capabilityKey("upscale", "apimart", "nano-banana-3"),
  capabilityKey("bg_remove", "fal", "bria-rmbg-2.0"),
  capabilityKey("vectorize", "fal", "fal-ai/recraft/vectorize"),
  capabilityKey("inpaint", "apimart", "nano-banana-3"),
  capabilityKey("inpaint", "apimart", "gpt-image-2-official"),
  capabilityKey("angle", "fal", ANGLE_MODEL_ID),
  capabilityKey("expand", "fal", "fal-ai/flux-2-pro/outpaint"),
  capabilityKey("decompose", "apimart", "nano-banana-3"),
  capabilityKey("decompose", "apimart", "seedream-5-pro"),
  capabilityKey("decompose", "fal", "bria-ad-delayer"),
  ...APIMART_VIDEO_MODELS.map((model) => capabilityKey("video_generate", "apimart", model)),
  capabilityKey("video_generate", "fal", MUSE_VIDEO_2_FAST_MODEL_ID),
  capabilityKey("video_edit", "fal", "fal-ai/seedvr/upscale/video"),
  ...APIMART_VIDEO_EDIT_MODELS.map((model) => capabilityKey("video_edit", "apimart", model)),
] as const;

export function getWorkflowCapabilityProvider(input: {
  taskType: string;
  providerModel: string;
  mediaInputCount?: number;
  tariffs?: PricingTariffSnapshot | null;
}): AIProvider | null {
  if (input.taskType === "video_edit" && input.providerModel === "fal-ai/seedvr/upscale/video")
    return "fal";
  if (input.taskType === "image_inpaint") {
    return input.providerModel === "nano-banana-3" || input.providerModel === "gpt-image-2-official"
      ? "apimart"
      : null;
  }
  if (input.taskType === "image_decompose") {
    if (input.providerModel === "nano-banana-3" || input.providerModel === "seedream-5-pro") {
      return "apimart";
    }
    return input.providerModel === "bria-ad-delayer" ? "fal" : null;
  }
  if (input.taskType === "image_upscale") {
    return input.providerModel === "nano-banana-3" ? "apimart" : "fal";
  }
  if (input.taskType === "image_background_remove") {
    return "fal";
  }
  if (input.taskType === "image_vectorize") {
    return input.providerModel === "fal-ai/recraft/vectorize" ? "fal" : null;
  }
  if (input.taskType === "image_angle")
    return input.providerModel === ANGLE_MODEL_ID ? "fal" : null;
  if (input.taskType === "image_expand") {
    return input.providerModel === "fal-ai/flux-2-pro/outpaint" ? "fal" : null;
  }
  if (isCatalogVideoModelId(input.providerModel)) {
    if (input.taskType !== "video_generate" || (input.mediaInputCount ?? 0) > 0) return null;
    return getValidatedCatalogVideoModel(input.providerModel, input.tariffs) ? "apimart" : null;
  }
  if (input.taskType === "video_generate" && input.providerModel === MUSE_VIDEO_2_FAST_MODEL_ID)
    return "fal";
  if (input.taskType === "video_generate" || input.taskType === "video_edit") {
    if (
      !apimartVideoModels.has(input.providerModel as VideoModel) ||
      (input.taskType === "video_edit" &&
        !apimartVideoEditModels.has(input.providerModel as VideoModel))
    ) {
      return null;
    }
    return "apimart";
  }
  if (input.taskType !== "image_generate") return null;

  if (input.providerModel === "nano-banana-2" && (input.mediaInputCount ?? 0) === 0) {
    return "fal";
  }
  if (
    input.providerModel === "seedream-4.5" ||
    input.providerModel === "nano-banana-2.1" ||
    input.providerModel === "ideogram-4.5" ||
    input.providerModel === "flux-3-image"
  )
    return "fal";
  if (apimartMidjourneyModels.has(input.providerModel)) return "apimart";
  return apimartImageModels.has(input.providerModel) ? "apimart" : null;
}
