export const REFERENCE_IMAGE_TOOL_SLUGS = new Set([
  "ai-thumbnail-generator",
  "sketch-to-image",
  "ai-background-changer",
  "ai-watermark-remover",
  "ai-character-sheet-generator",
  "ai-age-filter",
  "bald-filter",
  "buzz-cut-filter",
  "ai-hair-color-changer",
  "ai-product-photography",
  "photo-restoration",
]);
export function defaultMarketingRatio(_slug: string) {
  return "4:5" as const;
}
export function resolveStyleGeneration<
  T extends { toolSlug: string },
  P extends { prompt: string },
>(data: T, recipe: P) {
  return { ...data, ...recipe };
}
