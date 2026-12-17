export const DEMO_PATHS = ["/demo", "/demo/design", "/demo/video"] as const;
export function isDemoPath(pathname: string) {
  const path = pathname.toLowerCase().replace(/\/+$/, "");
  return DEMO_PATHS.some((item) => item === path);
}

/**
 * Route path constants
 * Single source of truth for all application routes
 */
export const ROUTES = {
  // App/session-aware routes
  HOME: "/app",
  PRICING: "/pricing",
  LOGIN: "/login",
  EXPLORE: "/explore",
  EXPLORE_DETAIL: "/explore/:slugOrId",
  PROFILE: "/u/:handle",

  PROJECTS: "/projects",
  BRAND_KITS: "/brand-kits",
  BRAND_KIT_NEW: "/brand-kits/new",
  BRAND_KIT_DETAIL: "/brand-kits/:brandKitId",
  ASSETS: "/assets",
  MOODBOARDS: "/moodboards",
  MOODBOARD_DETAIL: "/moodboards/:id",
  REVIEW: "/review/project/:projectId",
  REVIEW_INVITE: "/review/invite/:token",
  CANVAS_NEW: "/canvas/new",
  CANVAS: "/canvas/:id",
  FLOW_SHOWCASES: "/flows",
  FLOW_NEW: "/flows/new",
  FLOW: "/flows/:id",
  SHOWCASE_GETTING_STARTED: "/showcase/getting-started",
  BRAND_SETUP: "/brand-setup/:projectId",
  ADMIN: "/admin",
} as const;

export const HOME_RESUME_QUERY = "resumeDraft";

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];

/**
 * Helper to generate canvas route with project ID
 */
export function getCanvasRoute(projectId: string): string {
  return `/canvas/${projectId}`;
}

export function getNodeFlowRoute(projectId: string): string {
  return `/flows/${encodeURIComponent(projectId)}`;
}

export function getNewCanvasRoute(
  params?: Partial<Record<"importMedia" | "marketingTask" | "starterCase", string | null>>,
): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value) searchParams.set(key, value);
  }
  const search = searchParams.toString();
  return `${ROUTES.CANVAS_NEW}${search ? `?${search}` : ""}`;
}

export function getBrandSetupRoute(projectId: string): string {
  return `/brand-setup/${projectId}`;
}

export function getBrandKitRoute(brandKitId: string): string {
  return `/brand-kits/${encodeURIComponent(brandKitId)}`;
}

export function getMoodboardRoute(moodboardId: string): string {
  return `/moodboards/${encodeURIComponent(moodboardId)}`;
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

export function getReviewRoute(projectId: string, token?: string): string {
  const search = token ? `?token=${encodeURIComponent(token)}` : "";
  return `/review/project/${encodeURIComponent(projectId)}${search}`;
}
