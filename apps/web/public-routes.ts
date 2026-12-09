export const LOCALIZED_PUBLIC_LOCALES = ["zh-CN"] as const;

export const publicPreviewPaths: string[] = [];

/** Prerendered public URLs that stay reachable and must stay out of the sitemap. */
export const publicNoindexPaths: string[] = [];

export const publicRouteEntries: ReadonlyArray<{
  id: string;
  path: string;
  module: string;
  locales?: readonly string[];
}> = [
  { id: "home", path: "", module: "pages/root-redirect.tsx" },
  {
    id: "releases",
    path: "releases",
    module: "pages/oss-releases.tsx",
    locales: ["zh-CN"],
  },
];

export const publicPrerenderPaths: string[] = [];
