import { IMAGE_GENERATION_MARKETING_TOOL_SLUGS } from "./marketing-tool-catalog";

export * from "./marketing-tool-catalog";
export const MAX_BACKGROUND_DIRECTION_LENGTH = 300;

export function isBackgroundDirection(value: string) {
  const direction = value.trim();
  if (direction.startsWith("#")) return /^#[0-9a-f]{6}$/i.test(direction);
  return direction.length > 0 && direction.length <= MAX_BACKGROUND_DIRECTION_LENGTH;
}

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
