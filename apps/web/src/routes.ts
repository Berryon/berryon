import { type RouteConfig, route } from "@react-router/dev/routes";
import { LOCALIZED_PUBLIC_LOCALES, publicRouteEntries } from "../public-routes";

import { DEMO_PATHS } from "./lib/routes";

const publicRoutes: RouteConfig = [];

for (const entry of publicRouteEntries) {
  const entryPath = entry.path || "/";
  publicRoutes.push(route(entryPath, entry.module, { id: `public-${entry.id}` }));

  const entryLocales: readonly string[] = entry.locales ?? LOCALIZED_PUBLIC_LOCALES;
  for (const locale of entryLocales) {
    const localizedPath = entry.path ? `${locale}/${entry.path}` : locale;
    publicRoutes.push(route(localizedPath, entry.module, { id: `public-${locale}-${entry.id}` }));
  }
}

export default [
  ...publicRoutes,
  ...DEMO_PATHS.map((path) =>
    route(path.slice(1), "pages/demo/index.tsx", { id: `demo-${path.slice(1).replace("/", "-")}` }),
  ),
  route("*?", "catchall.tsx"),
] satisfies RouteConfig;
