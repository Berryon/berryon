export const BIG_HEAD_PHOTO_TOOL_SLUG = "big-head-photo-maker" as const;
export const RETRO_GEOMETRIC_POSTER_TOOL_SLUG = "retro-geometric-poster-maker" as const;

export const MAX_BACKGROUND_DIRECTION_LENGTH = 300;

export function isBackgroundDirection(value: string) {
  const direction = value.trim();
  if (direction.startsWith("#")) return /^#[0-9a-f]{6}$/i.test(direction);
  return direction.length > 0 && direction.length <= MAX_BACKGROUND_DIRECTION_LENGTH;
}

/**
 * Single source of truth for public marketing tool & image model page slugs accepted by
 * POST /api/marketing-tools/generate. Shared by apps/api and apps/web so newly launched
 * model pages cannot drift from the API allowlist.
 */
export const IMAGE_GENERATION_MARKETING_TOOL_SLUGS = [
  "ai-thumbnail-generator",
  "photo-to-crayon",
  "photo-to-illustration",
  "photo-to-oil-painting",
  "gpt-image-2",
  "gpt-image-2-5",
  "model-generator",
  "sketch-to-image",
  "nano-banana-3",
  "nano-banana-2",
  "clumsy-scribble-generator",
  "ai-background-changer",
  "ai-watermark-remover",
  "ai-logo-generator",
  "ai-character-sheet-generator",
  "photo-to-cartoon",
  "ai-vintage-poster-maker",
  "ai-80s-style",
  RETRO_GEOMETRIC_POSTER_TOOL_SLUG,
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
  BIG_HEAD_PHOTO_TOOL_SLUG,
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
  "seedream-5-lite",
  "seedream-5-pro",
  "seedream-5-5",
] as const;

export const FIXED_OPERATION_MARKETING_TOOL_SLUGS = [
  "ai-image-upscaler",
  "ai-background-remover",
  "image-layer-separator",
  "seedream-5-pro-layerize",
  "bria-ad-delayer",
] as const;

export type ImageGenerationMarketingToolSlug =
  (typeof IMAGE_GENERATION_MARKETING_TOOL_SLUGS)[number];

export type FixedOperationMarketingToolSlug = (typeof FIXED_OPERATION_MARKETING_TOOL_SLUGS)[number];

export type SupportedMarketingToolSlug =
  | ImageGenerationMarketingToolSlug
  | FixedOperationMarketingToolSlug;

const IMAGE_GENERATION_MARKETING_TOOL_SLUG_SET = new Set<string>(
  IMAGE_GENERATION_MARKETING_TOOL_SLUGS,
);

const SUPPORTED_MARKETING_TOOL_SLUG_SET = new Set<string>([
  ...IMAGE_GENERATION_MARKETING_TOOL_SLUGS,
  ...FIXED_OPERATION_MARKETING_TOOL_SLUGS,
]);

export function isImageGenerationMarketingToolSlug(
  toolSlug: string,
): toolSlug is ImageGenerationMarketingToolSlug {
  return IMAGE_GENERATION_MARKETING_TOOL_SLUG_SET.has(toolSlug);
}

export function isSupportedMarketingToolSlug(
  toolSlug: string,
): toolSlug is SupportedMarketingToolSlug {
  return SUPPORTED_MARKETING_TOOL_SLUG_SET.has(toolSlug);
}
