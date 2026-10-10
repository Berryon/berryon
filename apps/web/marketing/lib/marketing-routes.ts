import { browserImageToolPages } from "../data/browser-image-tools";
import { designStyleCollection } from "../data/design-style-collection";
import { newModelPageSlugs } from "../data/model-routes";
import { modelPages } from "../data/models";
import { toolPages } from "../data/tools";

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
  "/kling-4-0",
  "/minimax-h3",
  "/ai-motion-graphics-generator",
  "/megastructure",
  "/ai-megastructure-video",
  "/megalophobia-pictures",
] as const;

export function getMarketingRoutePaths() {
  return [
    ...STATIC_MARKETING_PATHS,
    ...designStyleCollection.map((style) => style.route),
    ...newModelPageSlugs.map((slug) => `/${slug}`),
    ...browserImageToolPages.map((page) => page.route),
    ...toolPages.map((page) => page.route),
    ...modelPages.map((page) => page.route),
  ];
}
