import {
  getAlternateLinks,
  getLocaleFromPath,
  getLocalizedPath,
  isEnglishOnlyToolPath,
  isMarketingLocale,
  MARKETING_LOCALES,
  type MarketingLocale,
  stripLocaleFromPath,
} from "../../marketing/lib/i18n";
import { getMarketingRoutePaths } from "../../marketing/lib/marketing-routes";
import { SITE_BASE_URL as SITE_URL } from "../../marketing/lib/routes";

const localizedPublicRoutes = new Set(getMarketingRoutePaths());
const englishOnlyPublicRoutes = new Set(["/guides/skincare-packaging-design"]);
const chineseOnlyRoutes = new Set([
  "/gpt-image-2-vs-nano-banana-2",
  "/guides/canvas",
  "/seedance-2-5",
  "/seedance-2-5-flash-vs-2-5",
  "/seedance-2-5-vs-2-0",
  "/kling-image-4-0-long-image",
  "/sora-alternative",
  "/ai-video-generator",
  "/ai-film-generator",
  "/ai-movie-trailer-generator",
  "/image-to-image",
  "/compare-pricing",
  "/enterprise",
]);

// Self-host (OSS) builds only mount the home, compare-pricing, and enterprise pages in en + zh-CN.
const IS_SELF_HOST = import.meta.env?.VITE_SELF_HOST_MODE === "true";
const SELF_HOST_LOCALIZED_ROUTES = new Set(["/", "/compare-pricing", "/enterprise"]);
const SELF_HOST_LOCALES: readonly MarketingLocale[] = ["en", "zh-CN"];

export function getPublicRouteLocales(pathname: string): readonly MarketingLocale[] {
  const path = stripLocaleFromPath(pathname);
  if (IS_SELF_HOST) return SELF_HOST_LOCALIZED_ROUTES.has(path) ? SELF_HOST_LOCALES : [];
  if (isEnglishOnlyToolPath(path) || englishOnlyPublicRoutes.has(path)) return ["en"];
  if (chineseOnlyRoutes.has(path)) return ["en", "zh-CN"];
  return localizedPublicRoutes.has(path) ? MARKETING_LOCALES : [];
}

export function getPublicLocale(pathname: string): MarketingLocale {
  return getLocaleFromPath(pathname);
}

export function getExplicitPublicLocale(pathname: string): MarketingLocale | undefined {
  const firstSegment = pathname.split("/").filter(Boolean)[0];
  return firstSegment && isMarketingLocale(firstSegment) ? firstSegment : undefined;
}

export function getPublicRoute(pathname: string): string {
  return stripLocaleFromPath(pathname);
}

export function getDocumentLanguage(pathname: string, appLanguage: string): MarketingLocale {
  if (isEnglishOnlyToolPath(pathname) || englishOnlyPublicRoutes.has(stripLocaleFromPath(pathname)))
    return "en";
  const explicitLocale = getExplicitPublicLocale(pathname);
  if (explicitLocale && (!IS_SELF_HOST || SELF_HOST_LOCALES.includes(explicitLocale))) {
    return explicitLocale;
  }

  const publicPath = stripLocaleFromPath(pathname);
  if (IS_SELF_HOST && SELF_HOST_LOCALIZED_ROUTES.has(publicPath)) return "en";
  if (localizedPublicRoutes.has(publicPath) || chineseOnlyRoutes.has(publicPath)) return "en";
  return appLanguage === "zh-CN" ? "zh-CN" : "en";
}

export function getLocalizedPublicPath(path: string, locale: MarketingLocale): string {
  const pathname = stripLocaleFromPath(path.split(/[?#]/)[0] || "/");
  if (IS_SELF_HOST) {
    return SELF_HOST_LOCALIZED_ROUTES.has(pathname) && SELF_HOST_LOCALES.includes(locale)
      ? getLocalizedPath(path, locale)
      : path;
  }
  if (
    !localizedPublicRoutes.has(pathname) &&
    !(locale === "zh-CN" && chineseOnlyRoutes.has(pathname))
  ) {
    return path;
  }
  return getLocalizedPath(path, locale);
}

export function getLocalizedCanonical(path: string, pathname: string): string {
  const localizedPath = getLocalizedPath(path, getLocaleFromPath(pathname));
  return `${SITE_URL}${localizedPath === "/" ? "" : localizedPath}`;
}

export function createPublicLocaleLinks(
  path: string,
  pathname: string,
  availableLocales?: readonly MarketingLocale[],
) {
  const links = getAlternateLinks(path, availableLocales).map(({ href, hreflang }) => ({
    tagName: "link" as const,
    rel: "alternate",
    hrefLang: hreflang,
    href: `${SITE_URL}${href === "/" ? "" : href}`,
  }));
  return [
    {
      tagName: "link" as const,
      rel: "canonical",
      href: getLocalizedCanonical(path, pathname),
    },
    ...links,
    {
      tagName: "link" as const,
      rel: "alternate",
      hrefLang: "x-default",
      href: `${SITE_URL}${path === "/" ? "" : path}`,
    },
  ];
}
