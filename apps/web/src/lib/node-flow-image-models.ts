import {
  type GPT_IMAGE_2_DEFAULT_DIMENSIONS_BY_RATIO,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
  IMAGE_MODEL_LIST,
  type ImageModelConfig,
  type NodeFlowImageDraft,
} from "@repo/shared";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings";

type ImageModel = NodeFlowImageDraft["model"];

export const NODE_FLOW_DEFAULT_IMAGE_MODEL: ImageModel = "seedream-5-lite";

/** Measured defaults for the models the node canvas launched with. */
function measuredDefaults(model: ImageModel): NodeFlowImageDraft | null {
  switch (model) {
    case "seedream-5-lite":
    case "seedream-5-pro":
    case "seedream-5.5":
    case "kling-v4-image":
      return { model, aspectRatio: "1:1", imageSize: "2K" };
    case "seedream-4.5":
      return { model, aspectRatio: "16:9", imageSize: "2K" };
    case "muse-image-2":
    case "flux-3.1-image":
    case "flux-3.1-image-fast":
    case "nano-banana-3":
    case "nano-banana-2":
    case "nano-banana-2.1":
      return { model, aspectRatio: "auto", imageSize: "1K" };
    default:
      return null;
  }
}

/**
 * Defaults derived from the registry for every other model: square (or the model's first fixed
 * ratio), the smallest size, the cheapest quality tier, and Midjourney's plain options.
 */
function registryDefaults(config: ImageModelConfig): NodeFlowImageDraft {
  const model = config.id;
  if (config.supportsCustomDimensions) {
    const ratio = "1:1" satisfies keyof typeof GPT_IMAGE_2_DEFAULT_DIMENSIONS_BY_RATIO;
    return {
      model,
      aspectRatio: ratio,
      imageSize: config.supportedSizes[0]!,
      quality: "low",
      ...getDefaultGptImage2Dimensions(ratio),
    };
  }
  const aspectRatio = config.supportedAspectRatios.includes("1:1")
    ? "1:1"
    : (config.supportedAspectRatios.find((ratio) => ratio !== "auto") ??
      config.supportedAspectRatios[0]!);
  const midjourney = config.supportsHd || config.supportsRaw || config.supportsReferenceStrength;
  return {
    model,
    aspectRatio,
    // Midjourney ties HD to 2K, so its plain default must be the non-HD 1K size.
    imageSize:
      midjourney && config.supportedSizes.includes("1K") ? "1K" : config.supportedSizes[0]!,
    ...(config.supportsQuality && { quality: "low" as const }),
    ...(midjourney && { midjourneyOptions: { hd: false, raw: false, referenceStrength: 1 } }),
  };
}

function isGenerationValid(image: NodeFlowImageDraft): boolean {
  try {
    resolveNodeFlowImageGeneration({ draft: { prompt: "", count: 1, image } }, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Starting settings for an image model on the node canvas, or null when the node canvas cannot
 * send that model. The node draft has no long-image options (skill/length), so Kling Image 4.0
 * Long Image stays in the design canvas, where its dedicated controls live.
 */
export function getNodeFlowImageModelDefaults(model: ImageModel): NodeFlowImageDraft | null {
  const config = getImageModelConfig(model);
  if (config.longImage) return null;
  const image = measuredDefaults(model) ?? registryDefaults(config);
  return isGenerationValid(image) ? image : null;
}

/**
 * Image models offered on the node canvas, in registry order (the design canvas order). Built from
 * the registry, so a newly added model appears here as soon as its defaults are valid.
 */
export const NODE_FLOW_IMAGE_MODELS: readonly ImageModelConfig[] = IMAGE_MODEL_LIST.filter(
  (model) => getNodeFlowImageModelDefaults(model.id) !== null,
);
