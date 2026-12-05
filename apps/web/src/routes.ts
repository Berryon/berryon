import { type RouteConfig, route } from "@react-router/dev/routes";
import { LOCALIZED_PUBLIC_LOCALES, publicRouteEntries } from "../public-routes";

const BLOG_ARTICLE_MODULE = "pages/public/blog-article.tsx";

const publicRoutes: RouteConfig = [];

for (const entry of publicRouteEntries) {
  if (entry.module === BLOG_ARTICLE_MODULE) continue;

  const entryPath = entry.path || "/";
  publicRoutes.push(route(entryPath, entry.module, { id: `public-${entry.id}` }));

  const entryLocales: readonly string[] =
    "locales" in entry && entry.locales ? entry.locales : LOCALIZED_PUBLIC_LOCALES;
  for (const locale of entryLocales) {
    const localizedPath = entry.path ? `${locale}/${entry.path}` : locale;
    publicRoutes.push(route(localizedPath, entry.module, { id: `public-${locale}-${entry.id}` }));
  }
}

export default [
  ...publicRoutes,
  // Collapse all English blog article routes into one dynamic route while keeping all
  // blog slugs in publicPrerenderPaths for static HTML generation.
  route("blog/:slug", BLOG_ARTICLE_MODULE, { id: "public-blog-article" }),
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
  route("*?", "catchall.tsx"),
] satisfies RouteConfig;
