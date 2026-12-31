import {
  type AIModel,
  type BuiltInVideoModel,
  findToolModel,
  getVideoModelConfig,
  IMAGE_MODEL_REGISTRY,
  type ImageModelConfig,
  isCatalogVideoModelId,
  VIDEO_MODEL_REGISTRY,
  type VideoModelConfig,
} from "@repo/shared";

type ModelDisplay = {
  descriptionKey: `modelDescriptions.${"image" | "video"}.${string}`;
};

export const IMAGE_MODEL_DISPLAY = {
  "muse-image-2": { descriptionKey: "modelDescriptions.image.muse_image_2" },
  "flux-3.1-image": { descriptionKey: "modelDescriptions.image.flux_3_1_image" },
  "flux-3.1-image-fast": { descriptionKey: "modelDescriptions.image.flux_3_1_image_fast" },
  "nano-banana-3": {
    descriptionKey: "modelDescriptions.image.nano_banana_3",
  },
  "gpt-image-2.5-flare": { descriptionKey: "modelDescriptions.image.gpt_image_25_flare" },
  "gpt-image-2.5-sunburst": { descriptionKey: "modelDescriptions.image.gpt_image_25_sunburst" },
  "gpt-image-2.6-flare": { descriptionKey: "modelDescriptions.image.gpt_image_26_flare" },
  "gpt-image-2.6-sunburst": { descriptionKey: "modelDescriptions.image.gpt_image_26_sunburst" },
  "gpt-image-2": {
    descriptionKey: "modelDescriptions.image.gpt_image_2",
  },
  "nano-banana-2.1": {
    descriptionKey: "modelDescriptions.image.nano_banana_2_1",
  },
  "nano-banana-2": {
    descriptionKey: "modelDescriptions.image.nano_banana_2",
  },
  "nano-banana-pro": {
    descriptionKey: "modelDescriptions.image.nano_banana_pro",
  },
  "seedream-4.5": {
    descriptionKey: "modelDescriptions.image.seedream_4_5",
  },
  "seedream-5-lite": {
    descriptionKey: "modelDescriptions.image.seedream_5_lite",
  },
  "seedream-5-pro": {
    descriptionKey: "modelDescriptions.image.seedream_5_pro",
  },
  "seedream-5.5": {
    descriptionKey: "modelDescriptions.image.seedream_5_5",
  },
  "kling-v4-image": {
    descriptionKey: "modelDescriptions.image.kling_v4_image",
  },
  "flux-2-pro": {
    descriptionKey: "modelDescriptions.image.flux_2_pro",
  },
  "flux-3-image": {
    descriptionKey: "modelDescriptions.image.flux_3_image",
  },
  "flux-3-image-klein": {
    descriptionKey: "modelDescriptions.image.flux_3_image_klein",
  },
  "ideogram-4.5": {
    descriptionKey: "modelDescriptions.image.ideogram_4_5",
  },
  "gpt-image-1.5": {
    descriptionKey: "modelDescriptions.image.gpt_image_1_5",
  },
  "midjourney-v8.2": {
    descriptionKey: "modelDescriptions.image.midjourney_v8_2",
  },
  "midjourney-v8.1": {
    descriptionKey: "modelDescriptions.image.midjourney_v8_1",
  },
  "midjourney-v7": {
    descriptionKey: "modelDescriptions.image.midjourney_v7",
  },
  "kling-v4-long-image": {
    descriptionKey: "modelDescriptions.image.kling_v4_long_image",
  },
} satisfies Record<AIModel, ModelDisplay>;

export const VIDEO_MODEL_DISPLAY = {
  "veo-3.1-fast-generate-preview": {
    descriptionKey: "modelDescriptions.video.veo_3_1_fast_generate_preview",
  },
  "veo-3.1-generate-preview": {
    descriptionKey: "modelDescriptions.video.veo_3_1_generate_preview",
  },
  "kling-v4.5-preview": { descriptionKey: "modelDescriptions.video.kling_45_preview" },
  "kling-v3-pro": {
    descriptionKey: "modelDescriptions.video.kling_v3_pro",
  },
  "seedance-v1.5-pro": {
    descriptionKey: "modelDescriptions.video.seedance_v1_5_pro",
  },
  "seedance-2.6": { descriptionKey: "modelDescriptions.video.seedance_2_6" },
  "pixverse-v7": { descriptionKey: "modelDescriptions.video.pixverse_v7" },
  "seedance-2.6-flash": { descriptionKey: "modelDescriptions.video.seedance_2_6_flash" },
  "seedance-2.5": { descriptionKey: "modelDescriptions.video.seedance_2_5" },
  "seedance-2-5-flash": { descriptionKey: "modelDescriptions.video.seedance_2_5_flash" },
  "seedance-2.0": {
    descriptionKey: "modelDescriptions.video.seedance_2_0",
  },
  "seedance-2.0-fast": {
    descriptionKey: "modelDescriptions.video.seedance_2_0_fast",
  },
  "happy-horse": {
    descriptionKey: "modelDescriptions.video.happy_horse",
  },
  "minimax-h3": {
    descriptionKey: "modelDescriptions.video.minimax_h3",
  },
  "grok-imagine-video-1.5": {
    descriptionKey: "modelDescriptions.video.grok_imagine_video_1_5",
  },
  "magi-2": {
    descriptionKey: "modelDescriptions.video.magi_2",
  },
  "muse-video-2": {
    descriptionKey: "modelDescriptions.video.muse_video_2",
  },
  "muse-video-2-fast": {
    descriptionKey: "modelDescriptions.video.muse_video_2_fast",
  },
  happywan: {
    descriptionKey: "modelDescriptions.video.happywan",
  },
  "happywan-prime": {
    descriptionKey: "modelDescriptions.video.happywan_prime",
  },
} satisfies Record<BuiltInVideoModel, ModelDisplay>;

export function getModelDescriptionKey(
  model: ImageModelConfig | VideoModelConfig,
): ModelDisplay["descriptionKey"] | undefined {
  if (model.id in IMAGE_MODEL_DISPLAY) {
    return IMAGE_MODEL_DISPLAY[model.id as AIModel]?.descriptionKey;
  }

  return VIDEO_MODEL_DISPLAY[model.id as BuiltInVideoModel]?.descriptionKey;
}

/**
 * Name shown in model pickers. Registry names are product names and stay untranslated; the one
 * exception is the Kling long-image mode, which reads as a feature name and is localized.
 */
export function modelMenuName(
  model: { id: string; name: string },
  translate: (key: "modelNames.klingV4LongImage") => string,
) {
  return model.id === "kling-v4-long-image" ? translate("modelNames.klingV4LongImage") : model.name;
}

export function getModelDisplayName(modelId: string): string {
  const tool = findToolModel(modelId);
  if (tool) return tool.displayName;

  const image = IMAGE_MODEL_REGISTRY[modelId as AIModel];
  if (image) return image.name;

  const video = VIDEO_MODEL_REGISTRY[modelId as BuiltInVideoModel];
  if (video) return video.name;

  if (isCatalogVideoModelId(modelId)) {
    try {
      const catalogModel = getVideoModelConfig(modelId);
      if (catalogModel?.name) return catalogModel.name;
    } catch {}
  }

  const segments = modelId.split("/").filter(Boolean);
  return segments.at(-1) || modelId;
}
