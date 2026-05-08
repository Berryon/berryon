/**
 * Route path constants
 * Single source of truth for all application routes
 */
export const ROUTES = {
  // Public routes (marketing / auth)
  LANDING: "/",
  PRICING: "/pricing",
  IMAGE_TOOLS: "/image-tools",
  LOGIN: "/login",
  CHANGELOG: "/changelog",
  PRIVACY: "/privacy",
  TERMS: "/terms",

  // Protected routes - App
  HOME: "/home",
  PROJECTS: "/projects",
  CANVAS: "/canvas/:id",
  ADMIN: "/admin",
} as const;

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];

/**
 * Helper to generate canvas route with project ID
 */
export function getCanvasRoute(projectId: string): string {
  return `/canvas/${projectId}`;
}
