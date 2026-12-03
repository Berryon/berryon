import { isImageGenerationMarketingToolSlug, isSupportedMarketingToolSlug } from "@repo/shared";
import { bigHeadPhotoToolSlug } from "./big-head-photo-recipe";
import { retroGeometricPosterToolSlug } from "./retro-geometric-poster-recipe";

const REFERENCE_IMAGE_TOOL_SLUGS = new Set([
  "ai-thumbnail-generator",
  "photo-to-crayon",
  "sketch-to-image",
  "photo-to-illustration",
  "photo-to-oil-painting",
  "clumsy-scribble-generator",
  "ai-background-changer",
  "ai-watermark-remover",
  "ai-character-sheet-generator",
  "photo-to-cartoon",
  "ai-vintage-poster-maker",
  "ai-80s-style",
  retroGeometricPosterToolSlug,
  "ai-risograph-generator",
  "ai-cyanotype-generator",
  "ai-stipple-generator",
  "ai-woodcut-generator",
  "ai-etching-generator",
  "ai-linocut-generator",
  "ai-silkscreen-generator",
  "cut-paper-collage-maker",
  "photo-to-anime",
  "photo-to-comic",
  "ai-claymation-filter",
  "ai-dreamcore-generator",
  "ai-fauvism-generator",
  "ai-christmas-photo",
  "ai-candy-cane-photo",
  "game-camera",
  "ai-age-filter",
  "bald-filter",
  "buzz-cut-filter",
  "ai-hair-color-changer",
  "ai-product-photography",
  "photo-restoration",
  bigHeadPhotoToolSlug,
]);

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
