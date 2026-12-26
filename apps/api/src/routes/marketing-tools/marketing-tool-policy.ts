import { isImageGenerationMarketingToolSlug, isSupportedMarketingToolSlug } from "@repo/shared";
import { REFERENCE_IMAGE_TOOL_SLUGS } from "./style-generation";
export function isImageGenerationMarketingTool(toolSlug: string) {
  return isImageGenerationMarketingToolSlug(toolSlug);
}

export function isSupportedMarketingTool(toolSlug: string) {
  return isSupportedMarketingToolSlug(toolSlug);
}

export function isReferenceImageMarketingTool(toolSlug: string) {
  return REFERENCE_IMAGE_TOOL_SLUGS.has(toolSlug);
}

export function validateMarketingToolReferenceImages(
  toolSlug: string,
  referenceImages: string[] | undefined,
) {
  if (toolSlug === "ai-background-changer" && referenceImages?.length !== 1) {
    return "Exactly one reference image is required";
  }
  if (!isReferenceImageMarketingTool(toolSlug)) {
    return null;
  }

  return referenceImages?.length ? null : "Reference image is required";
}
