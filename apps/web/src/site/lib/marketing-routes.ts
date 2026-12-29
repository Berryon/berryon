import { BROWSER_IMAGE_TOOL_IDS } from "../data/browser-image-tool-types";
import { newModelPageSlugs } from "../data/model-routes";

export const STATIC_MARKETING_PATHS = [
  "/ai-thumbnail-generator",
  "/image-to-prompt",
  "/seamless-texture-generator",
  "/normal-map-generator",
  "/",
  "/tools",
  "/pricing",
  "/privacy",
  "/terms",
  "/changelog",
  "/image-tools",
  "/social-media-image-resizer",
  "/before-after-image-maker",
  "/prompts",
  "/image-layer-separator",
  "/seedream-5-pro-layerize",
  "/bria-ad-delayer",
  "/gpt-image-2-5",
  "/sketch-to-image",
  "/grok-imagine-video",
  "/seedance-2-6",
  "/pixverse-v7",
  "/seedance-2-6-flash",
  "/seedance-2-5-flash",
  "/seedance-2-5-flash-vs-2-5",
  "/kling-4-5-preview",
  "/muse-video-2",
  "/kling-4-0",
  "/magi-2",
  "/happywan",
  "/muse-image-2",
  "/flux-3-1-image",
  "/nano-banana-3",
  "/minimax-h3",
  "/ai-motion-graphics-generator",
  "/megastructure",
  "/ai-megastructure-video",
  "/megalophobia-pictures",
] as const;

// Keep content out of language initialization; marketing-routes.test.ts verifies these paths.
const DESIGN_STYLE_PATHS = [
  "/ascii-art-generator",
  "/image-dithering",
  "/swiss-poster-maker",
  "/brutalist-poster-maker",
] as const;

const TOOL_PATHS = [
  "/ai-background-remover",
  "/ai-watermark-remover",
  "/ai-image-upscaler",
  "/ai-logo-generator",
  "/ai-character-sheet-generator",
  "/ai-age-filter",
  "/bald-filter",
  "/buzz-cut-filter",
  "/ai-hair-color-changer",
  "/ai-product-photography",
  "/photo-restoration",
] as const;

const MODEL_PATHS = [
  "/gpt-image-2",
  "/nano-banana-2",
  "/seedream-5-lite",
  "/seedream-5-pro",
  "/seedream-5-5",
  "/kling-image-4-0",
  "/seedance-2-0",
] as const;

export function getMarketingRoutePaths() {
  return [
    ...STATIC_MARKETING_PATHS,
    ...DESIGN_STYLE_PATHS,
    ...newModelPageSlugs.map((slug) => `/${slug}`),
    ...BROWSER_IMAGE_TOOL_IDS.map((id) => `/${id}`),
    ...TOOL_PATHS,
    ...MODEL_PATHS,
  ];
}
