/**
 * Route path constants
 * Single source of truth for all application routes
 */
export const ROUTES = {
  // Public/session-aware routes (marketing / auth / explore)
  HOME: "/",
  LANDING: "/landing",
  PRICING: "/pricing",
  IMAGE_TOOLS: "/image-tools",
  LOGIN: "/login",
  CHANGELOG: "/changelog",
  PRIVACY: "/privacy",
  TERMS: "/terms",
  EXPLORE_DETAIL: "/explore/:slugOrId",
  PROFILE: "/u/:handle",

  // Protected routes - App
  PROJECTS: "/projects",
  CANVAS: "/canvas/:id",
  BRAND_SETUP: "/brand-setup/:projectId",
  ADMIN: "/admin",
} as const;

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];

/**
 * Helper to generate canvas route with project ID
 */
export function getCanvasRoute(projectId: string): string {
  return `/canvas/${projectId}`;
}

export function getBrandSetupRoute(projectId: string): string {
  return `/brand-setup/${projectId}`;
}

/**
 * Helper to generate explore work route with optional selected asset
 */
export function getExploreWorkRoute(slugOrId: string, assetId?: string): string {
  const search = assetId ? `?asset=${encodeURIComponent(assetId)}` : "";
  return `/explore/${encodeURIComponent(slugOrId)}${search}`;
}

/**
 * Helper to generate public profile route with creator handle
 */
export function getProfileRoute(handle: string): string {
  return `/u/${encodeURIComponent(handle)}`;
}
