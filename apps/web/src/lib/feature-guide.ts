export const FEATURE_GUIDE_URL = "https://berryon.art/zh-CN/guides/canvas";
const LOCAL_FEATURE_GUIDE_URL = "http://localhost:4321/zh-CN/guides/canvas";

export interface FeatureGuideRuntimeLocation {
  hostname: string;
  protocol: string;
}

export const FEATURE_GUIDE_SOURCES = [
  "sidebar",
  "empty_canvas",
  "release_dialog",
  "legacy_route",
] as const;

export type FeatureGuideSource = (typeof FEATURE_GUIDE_SOURCES)[number];

function getBrowserLocation(): FeatureGuideRuntimeLocation | undefined {
  if (typeof window === "undefined") return undefined;
  return window.location;
}

export function getFeatureGuideBaseUrl(
  runtimeLocation: FeatureGuideRuntimeLocation | undefined = getBrowserLocation(),
): string {
  if (!runtimeLocation) return FEATURE_GUIDE_URL;

  const { hostname, protocol } = runtimeLocation;

  if (hostname === "berryon.localhost") {
    return `${protocol}//marketing.berryon.localhost/zh-CN/guides/canvas`;
  }

  const portlessSuffix = ".berryon.localhost";
  if (hostname.endsWith(portlessSuffix)) {
    const worktreePrefix = hostname.slice(0, -portlessSuffix.length);
    if (worktreePrefix) {
      return `${protocol}//${worktreePrefix}.marketing.berryon.localhost/zh-CN/guides/canvas`;
    }
  }

  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") {
    return LOCAL_FEATURE_GUIDE_URL;
  }

  return FEATURE_GUIDE_URL;
}

export function getFeatureGuideUrl(
  source: FeatureGuideSource,
  runtimeLocation?: FeatureGuideRuntimeLocation,
): string {
  const url = new URL(getFeatureGuideBaseUrl(runtimeLocation));
  url.searchParams.set("guide_source", source);
  return url.toString();
}
