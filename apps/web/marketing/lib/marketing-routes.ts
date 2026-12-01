import { BROWSER_IMAGE_TOOL_IDS } from "../data/browser-image-tool-types";
import { newModelPageSlugs } from "../data/model-routes";

export const STATIC_MARKETING_PATHS = [
  "/ai-thumbnail-generator",
  "/image-to-prompt",
  "/seamless-texture-generator",
  "/normal-map-generator",
  "/",
  "/tools",
  "/styles",
  "/pricing",
  "/privacy",
  "/terms",
  "/changelog",
  "/image-tools",
  "/social-media-image-resizer",
  "/before-after-image-maker",
  "/clumsy-scribble-generator",
  "/photo-to-anime",
  "/photo-to-comic",
  "/ai-claymation-filter",
  "/prompts",
  "/image-layer-separator",
  "/seedream-5-pro-layerize",
  "/bria-ad-delayer",
  "/gpt-image-2-5",
  "/sketch-to-image",
  "/grok-imagine-video",
  "/seedance-2-5-flash",
  "/seedance-2-5-flash-vs-2-5",
  "/kling-4-0",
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
  "/ai-dreamcore-generator",
  "/ai-fauvism-generator",
  "/ai-christmas-photo",
] as const;

const TOOL_PATHS = [
  "/photo-to-illustration",
  "/photo-to-oil-painting",
  "/photo-to-crayon",
  "/ai-dreamcore-generator",
  "/ai-fauvism-generator",
  "/ai-christmas-photo",
  "/ai-future-art-generator",
  "/retro-geometric-poster-maker",
  "/big-head-photo-maker",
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
  "/photo-to-cartoon",
  "/ai-vintage-poster-maker",
  "/ai-risograph-generator",
  "/ai-cyanotype-generator",
  "/ai-stipple-generator",
  "/ai-woodcut-generator",
  "/ai-etching-generator",
  "/ai-linocut-generator",
  "/ai-silkscreen-generator",
  "/cut-paper-collage-maker",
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
