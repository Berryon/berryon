import { ROUTES } from "./routes.ts";

type RouteDefinition = {
  id: string;
  path?: string;
  children?: readonly RouteDefinition[];
  developmentOnly?: boolean;
  fallback?: boolean;
  modal?: boolean;
};

// App.tsx supplies elements; hosting uses the same paths without loading the browser app.
export const APP_ROUTE_CONFIG = [
  { id: "landing", path: "/landing" },
  { id: "welcome", path: "/welcome" },
  { id: "changelog", path: "/changelog" },
  { id: "imageTools", path: "/image-tools" },
  { id: "privacy", path: "/privacy" },
  { id: "terms", path: "/terms" },
  { id: "gettingStarted", path: ROUTES.SHOWCASE_GETTING_STARTED },
  { id: "oauthCallback", path: "/oauth-callback" },
  { id: "review", path: ROUTES.REVIEW },
  { id: "reviewInvite", path: ROUTES.REVIEW_INVITE },
  { id: "login", path: ROUTES.LOGIN },
  { id: "register", path: "/register" },
  { id: "contentLayout", children: [{ id: "profile", path: ROUTES.PROFILE }] },
  { id: "home", path: ROUTES.HOME },
  { id: "exploreDetail", path: ROUTES.EXPLORE_DETAIL, modal: true },
  {
    id: "appLayout",
    children: [
      { id: "projects", path: ROUTES.PROJECTS },
      { id: "brandKits", path: ROUTES.BRAND_KITS },
      { id: "brandKitNew", path: ROUTES.BRAND_KIT_NEW },
      { id: "brandKitDetail", path: ROUTES.BRAND_KIT_DETAIL },
      { id: "assets", path: ROUTES.ASSETS },
      { id: "moodboards", path: ROUTES.MOODBOARDS },
      { id: "moodboardDetail", path: ROUTES.MOODBOARD_DETAIL },
      { id: "legacyProjects", path: "/projects/*" },
      { id: "explore", path: ROUTES.EXPLORE },
      { id: "admin", path: ROUTES.ADMIN },
    ],
  },
  { id: "legacySettings", path: "/settings" },
  { id: "legacyCanvasBase", path: "/canvas" },
  { id: "legacyBrandSetupBase", path: "/brand-setup" },
  { id: "legacyProfileBase", path: "/u" },
  { id: "legacyCanvas", path: "/canvas/*" },
  { id: "legacyBrandSetup", path: "/brand-setup/*" },
  { id: "legacyExplore", path: "/explore/*" },
  { id: "legacyProfile", path: "/u/*" },
  { id: "agentPanelLab", path: "/dev/agent-panel-lab", developmentOnly: true },
  { id: "decomposeLab", path: "/dev/decompose-lab", developmentOnly: true },
  { id: "layerAgentLab", path: "/dev/layer-agent-lab", developmentOnly: true },
  { id: "editTextLab", path: "/dev/edit-text-lab", developmentOnly: true },
  { id: "pdpBoardLab", path: "/dev/pdp-board-lab", developmentOnly: true },
  { id: "homeDemoLab", path: "/dev/home-demo", developmentOnly: true },
  { id: "homeFilmLab", path: "/dev/home-film", developmentOnly: true },
  {
    id: "canvasLayout",
    children: [
      { id: "canvasNew", path: ROUTES.CANVAS_NEW },
      { id: "flowNew", path: ROUTES.FLOW_NEW },
      { id: "flow", path: ROUTES.FLOW },
      { id: "brandSetup", path: ROUTES.BRAND_SETUP },
      { id: "canvas", path: ROUTES.CANVAS },
    ],
  },
  { id: "notFound", path: "*", fallback: true },
] as const satisfies readonly RouteDefinition[];

type RouteIds<T> = T extends { id: infer Id extends string }
  ? Id | (T extends { children: readonly (infer Child)[] } ? RouteIds<Child> : never)
  : never;

export type AppRouteId = RouteIds<(typeof APP_ROUTE_CONFIG)[number]>;
export type AppRouteDefinition = Omit<RouteDefinition, "id" | "children"> & {
  id: AppRouteId;
  children?: AppRouteDefinition[];
};

export function appRoutes(development = false): AppRouteDefinition[] {
  const filter = (routes: readonly RouteDefinition[]): AppRouteDefinition[] =>
    routes
      .filter((route) => development || !route.developmentOnly)
      .map(({ children, ...route }) => ({
        ...route,
        id: route.id as AppRouteId,
        ...(children ? { children: filter(children) } : {}),
      }));
  return filter(APP_ROUTE_CONFIG);
}

export function productionAppRoutePaths(): string[] {
  const paths: string[] = [];
  const collect = (routes: AppRouteDefinition[]) => {
    for (const route of routes) {
      if (route.fallback) continue;
      if (route.path) paths.push(route.path);
      if (route.children) collect(route.children);
    }
  };
  collect(appRoutes());
  return paths;
}
