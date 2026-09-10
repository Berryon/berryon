import {
  type AIModel,
  type AspectRatio,
  aspectRatioSchema,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
  type ImageQuality,
  resolveImageOutputCount,
} from "@repo/shared";

export const AGENT_AUTO_IMAGE_MODEL: AIModel = "gpt-image-2.5-flare";
export const AGENT_AUTO_IMAGE_QUALITY: ImageQuality = "medium";

interface AgentImageRequestDefaults {
  aspectRatio: AspectRatio;
  numberOfImages: number;
  quality?: ImageQuality;
  width?: number;
  height?: number;
}

export function resolveAgentImageRequestDefaults(
  model: AIModel,
  rawAspectRatio: string,
  requestedCount = 1,
): AgentImageRequestDefaults {
  const parsedAspectRatio = aspectRatioSchema.safeParse(rawAspectRatio);
  const aspectRatio = parsedAspectRatio.success ? parsedAspectRatio.data : "1:1";
  const modelConfig = getImageModelConfig(model);
  const numberOfImages = resolveImageOutputCount(modelConfig, requestedCount);
  const quality = modelConfig.supportsQuality ? AGENT_AUTO_IMAGE_QUALITY : undefined;

  if (!modelConfig.supportsCustomDimensions) {
    return {
      aspectRatio,
      numberOfImages,
      ...(quality ? { quality } : {}),
    };
  }

  if (aspectRatio === "auto") {
    return {
      aspectRatio,
      numberOfImages,
      ...(quality ? { quality } : {}),
    };
  }

  const dimensions = getDefaultGptImage2Dimensions(aspectRatio);
  if (!dimensions) {
    return {
      aspectRatio: "auto",
      numberOfImages,
      ...(quality ? { quality } : {}),
    };
  }

  return {
    aspectRatio,
    numberOfImages,
    ...(quality ? { quality } : {}),
    ...dimensions,
  };
}
