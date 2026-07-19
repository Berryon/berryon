export const FEATURE_GUIDE_URL = "https://berryon.art/zh-CN/guides/canvas";

export const FEATURE_GUIDE_SOURCES = [
  "sidebar",
  "empty_canvas",
  "release_dialog",
  "legacy_route",
] as const;

export type FeatureGuideSource = (typeof FEATURE_GUIDE_SOURCES)[number];

export function getFeatureGuideUrl(source: FeatureGuideSource): string {
  const url = new URL(FEATURE_GUIDE_URL);
  url.searchParams.set("guide_source", source);
  return url.toString();
}
