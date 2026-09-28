import { type RouteConfig, route } from "@react-router/dev/routes";
import { LOCALIZED_PUBLIC_LOCALES, publicRouteEntries } from "../public-routes";

const publicRoutes = publicRouteEntries.map((entry) =>
  route(entry.path || "/", entry.module, { id: `public-${entry.id}` }),
);

const localizedPublicRoutes = LOCALIZED_PUBLIC_LOCALES.flatMap((locale) =>
  publicRouteEntries
    .filter(
      (entry) =>
        !("locales" in entry) || (entry.locales?.some((value) => value === locale) ?? true),
    )
    .map((entry) =>
      route(entry.path ? `${locale}/${entry.path}` : locale, entry.module, {
        id: `public-${locale}-${entry.id}`,
      }),
    ),
);

export default [
  ...publicRoutes,
  route("gpt-image-2-vs-nano-banana-2", "pages/public/model-comparison.tsx"),
  route("guides/canvas", "pages/public/canvas-guide.tsx", {
    id: "public-canvas-guide-en",
  }),
  route("zh-CN/gpt-image-2-vs-nano-banana-2", "pages/public/model-comparison.tsx", {
    id: "public-model-comparison-zh-cn",
  }),
  route("zh-CN/guides/canvas", "pages/public/canvas-guide.tsx", {
    id: "public-canvas-guide-zh-cn",
  }),
  ...localizedPublicRoutes,
  route("*?", "catchall.tsx"),
] satisfies RouteConfig;
