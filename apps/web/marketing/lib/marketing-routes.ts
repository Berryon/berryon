import { browserImageToolPages } from "../data/browser-image-tools";
import { modelPages } from "../data/models";
import { toolPages } from "../data/tools";

export const STATIC_MARKETING_PATHS = [
  "/",
  "/styles",
  "/pricing",
  "/privacy",
  "/terms",
  "/changelog",
  "/image-tools",
  "/clumsy-scribble-generator",
  "/photo-to-anime",
  "/photo-to-comic",
  "/ai-claymation-filter",
  "/prompts",
  "/image-layer-separator",
  "/seedream-5-pro-layerize",
  "/gpt-image-2-5",
  "/sketch-to-image",
] as const;

export function getMarketingRoutePaths() {
  return [
    ...STATIC_MARKETING_PATHS,
    ...browserImageToolPages.map((page) => page.route),
    ...toolPages.map((page) => page.route),
    ...modelPages.map((page) => page.route),
  ];
}
