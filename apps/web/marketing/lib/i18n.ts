export const DEFAULT_LOCALE = "en";
export const MARKETING_LOCALES = ["en", "zh-CN", "ja", "ko"] as const;
export const LOCALE_PREFERENCE_COOKIE_NAME = "berryon_marketing_locale";
export const LOCALE_PREFERENCE_STORAGE_KEY = "berryon.marketing.locale";

export type MarketingLocale = (typeof MARKETING_LOCALES)[number];

export const localeLabels: Record<MarketingLocale, string> = {
  en: "English",
  "zh-CN": "中文",
  ja: "日本語",
  ko: "한국어",
};

export const localeHtmlLang: Record<MarketingLocale, string> = {
  en: "en",
  "zh-CN": "zh-CN",
  ja: "ja",
  ko: "ko",
};

export const localeDateFormat: Record<MarketingLocale, string> = {
  en: "en",
  "zh-CN": "zh-CN",
  ja: "ja-JP",
  ko: "ko-KR",
};

export function isMarketingLocale(value: string): value is MarketingLocale {
  return MARKETING_LOCALES.includes(value as MarketingLocale);
}

export function resolveLocale(locale: string | undefined): MarketingLocale {
  return locale && isMarketingLocale(locale) ? locale : DEFAULT_LOCALE;
}

function normalizeLanguageTag(languageTag: string) {
  return languageTag.trim().split(";")[0]?.split(",")[0]?.toLowerCase() ?? "";
}

export function resolveLocaleFromLanguageTag(languageTag: string): MarketingLocale | undefined {
  const normalizedTag = normalizeLanguageTag(languageTag);

  if (!normalizedTag) {
    return undefined;
  }

  if (normalizedTag === "zh-cn" || normalizedTag.startsWith("zh-")) {
    return "zh-CN";
  }

  if (normalizedTag === "ja" || normalizedTag.startsWith("ja-")) {
    return "ja";
  }

  if (normalizedTag === "ko" || normalizedTag.startsWith("ko-")) {
    return "ko";
  }

  if (normalizedTag === "en" || normalizedTag.startsWith("en-")) {
    return "en";
  }

  return undefined;
}

export function resolveLocaleFromLanguageTags(
  languageTags: readonly string[],
): MarketingLocale | undefined {
  for (const languageTag of languageTags) {
    const locale = resolveLocaleFromLanguageTag(languageTag);
    if (locale) {
      return locale;
    }
  }

  return undefined;
}

export function normalizeInternalPath(path: string): string {
  if (!path || path === "/") {
    return "/";
  }

  const pathWithLeadingSlash = path.startsWith("/") ? path : `/${path}`;
  return pathWithLeadingSlash.replace(/\/+$/, "") || "/";
}

export function isLocalizableHref(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//");
}

export function getLocaleFromPath(pathname: string): MarketingLocale {
  const [, firstSegment] = normalizeInternalPath(pathname).split("/");
  return resolveLocale(firstSegment);
}

export function stripLocaleFromPath(pathname: string): string {
  const normalizedPath = normalizeInternalPath(pathname);
  const [, firstSegment, ...rest] = normalizedPath.split("/");

  if (!isMarketingLocale(firstSegment)) {
    return normalizedPath;
  }

  return normalizeInternalPath(rest.length > 0 ? `/${rest.join("/")}` : "/");
}

export function getLocalizedPath(path: string, locale: MarketingLocale): string {
  if (!isLocalizableHref(path)) {
    return path;
  }

  const hashIndex = path.indexOf("#");
  const pathname = hashIndex >= 0 ? path.slice(0, hashIndex) || "/" : path;
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : "";
  const pathWithoutLocale = stripLocaleFromPath(pathname);
  if (locale === DEFAULT_LOCALE) {
    return `${pathWithoutLocale}${hash}`;
  }

  const localizedPath = pathWithoutLocale === "/" ? `/${locale}` : `/${locale}${pathWithoutLocale}`;
  return `${localizedPath}${hash}`;
}

export function getAlternateLinks(
  canonicalPath: string,
  availableLocales: readonly MarketingLocale[] = MARKETING_LOCALES,
) {
  return availableLocales.map((locale) => ({
    href: getLocalizedPath(canonicalPath, locale),
    hreflang: localeHtmlLang[locale],
    locale,
  }));
}
