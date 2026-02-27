/**
 * Route path constants
 * Single source of truth for all application routes
 */
export const ROUTES = {
  // Public routes (marketing / auth)
  LANDING: "/welcome",
  PRICING: "/pricing",
  LOGIN: "/login",
  REGISTER: "/register",

  // Protected routes - App
  HOME: "/",
  PROJECTS: "/projects",
  CANVAS: "/canvas/:id",
  SETTINGS: "/settings",
  ADMIN: "/admin",
} as const;

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];

/**
 * Helper to generate canvas route with project ID
 */
export function getCanvasRoute(projectId: string): string {
  return `/canvas/${projectId}`;
}

/**
 * Helper to generate settings route with specific tab
 */
export function getSettingsRoute(tab?: "account" | "billing" | "usage"): string {
  if (tab && tab !== "account") {
    return `/settings?tab=${tab}`;
  }
  return "/settings";
}
