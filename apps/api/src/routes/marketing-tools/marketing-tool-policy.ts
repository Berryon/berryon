import { bigHeadPhotoToolSlug } from "./big-head-photo-recipe";
import { retroGeometricPosterToolSlug } from "./retro-geometric-poster-recipe";

const IMAGE_GENERATION_TOOL_SLUGS = new Set([
  "ai-thumbnail-generator",
  "photo-to-crayon",
  "photo-to-illustration",
  "photo-to-oil-painting",
  "gpt-image-2",
  "gpt-image-2-5",
  "model-generator",
  "sketch-to-image",
  "nano-banana-2",
  "clumsy-scribble-generator",
  "ai-watermark-remover",
  "ai-logo-generator",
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
  "ai-future-art-generator",
  bigHeadPhotoToolSlug,
  "ai-christmas-photo",
  "ai-candy-cane-photo",
  "game-camera",
  "ai-age-filter",
  "bald-filter",
  "buzz-cut-filter",
  "ai-hair-color-changer",
  "ai-product-photography",
  "photo-restoration",
  "seamless-texture-generator",
  "kling-image-4-0-long-image",
  "kling-image-4-0",
  "seedream-5-5",
]);

const REFERENCE_IMAGE_TOOL_SLUGS = new Set([
  "ai-thumbnail-generator",
  "photo-to-crayon",
  "sketch-to-image",
  "photo-to-illustration",
  "photo-to-oil-painting",
  "clumsy-scribble-generator",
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
  return IMAGE_GENERATION_TOOL_SLUGS.has(toolSlug);
}

export function isSupportedMarketingTool(toolSlug: string) {
  return (
    isImageGenerationMarketingTool(toolSlug) ||
    [
      "ai-image-upscaler",
      "ai-background-remover",
      "image-layer-separator",
      "seedream-5-pro-layerize",
      "bria-ad-delayer",
    ].includes(toolSlug)
  );
}

export function isReferenceImageMarketingTool(toolSlug: string) {
  return REFERENCE_IMAGE_TOOL_SLUGS.has(toolSlug);
}

export function validateMarketingToolReferenceImages(
  toolSlug: string,
  referenceImages: string[] | undefined,
) {
  if (!isReferenceImageMarketingTool(toolSlug)) {
    return null;
  }

  return referenceImages?.length ? null : "Reference image is required";
}
