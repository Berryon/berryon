export const FEATURE_GUIDE_URL = "/zh-CN/guides/canvas";

export const FEATURE_GUIDE_SOURCES = [
  "sidebar",
  "empty_canvas",
  "release_dialog",
  "legacy_route",
] as const;

export type FeatureGuideSource = (typeof FEATURE_GUIDE_SOURCES)[number];

export function getFeatureGuideBaseUrl(): string {
  return FEATURE_GUIDE_URL;
}

export function getFeatureGuideUrl(source: FeatureGuideSource): string {
  return `${FEATURE_GUIDE_URL}?guide_source=${source}`;
}
