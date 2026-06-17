import {
  type AIModel,
  type AspectRatio,
  type ImageQuality,
  aspectRatioSchema,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
} from "@repo/shared";

export const AGENT_AUTO_IMAGE_MODEL: AIModel = "gpt-image-2";
export const AGENT_AUTO_IMAGE_QUALITY: ImageQuality = "medium";

interface AgentImageRequestDefaults {
  aspectRatio: AspectRatio;
  quality?: ImageQuality;
  width?: number;
  height?: number;
}

export function resolveAgentImageRequestDefaults(
  model: AIModel,
  rawAspectRatio: string,
): AgentImageRequestDefaults {
  const parsedAspectRatio = aspectRatioSchema.safeParse(rawAspectRatio);
  const aspectRatio = parsedAspectRatio.success ? parsedAspectRatio.data : "1:1";
  const modelConfig = getImageModelConfig(model);
  const quality = modelConfig.supportsQuality ? AGENT_AUTO_IMAGE_QUALITY : undefined;

  if (!modelConfig.supportsCustomDimensions) {
    return {
      aspectRatio,
      ...(quality ? { quality } : {}),
    };
  }

  if (aspectRatio === "auto") {
    return {
      aspectRatio,
      ...(quality ? { quality } : {}),
    };
  }

  const dimensions = getDefaultGptImage2Dimensions(aspectRatio);
  if (!dimensions) {
    return {
      aspectRatio: "auto",
      ...(quality ? { quality } : {}),
    };
  }

  return {
    aspectRatio,
    ...(quality ? { quality } : {}),
    ...dimensions,
  };
}
