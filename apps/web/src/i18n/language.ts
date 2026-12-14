import { persistLocalePreference, readLocalePreference } from "../lib/locale-preference";
import { resolveLocaleFromLanguageTags } from "../site/lib/i18n";
import { type AppLanguage, DEFAULT_LANGUAGE } from "./config";

export function isSupportedLanguage(value: string): value is AppLanguage {
  return value === "en" || value === "zh-CN";
}

export function normalizeLanguage(value?: string | null): AppLanguage {
  if (!value) {
    return DEFAULT_LANGUAGE;
  }

  if (value.toLowerCase().startsWith("zh")) {
    return "zh-CN";
  }

  return "en";
}

export function detectInitialLanguage(): AppLanguage {
  if (typeof window === "undefined") {
    return DEFAULT_LANGUAGE;
  }

  const preferredLocale = readLocalePreference();
  if (preferredLocale) return normalizeLanguage(preferredLocale);

  return detectBrowserLanguage();
}

/**
 * Browser fallback when the user never chose a language. Uses the same rule as the public pages'
 * first-visit redirect (first supported tag of the ordered `navigator.languages` list), so the
 * marketing site and the app can never disagree about the same browser, e.g. ["fr", "zh-CN"]
 * resolves to Chinese in both instead of "first tag only" (English) in the app.
 */
export function detectBrowserLanguage(): AppLanguage {
  const { languages, language } = window.navigator;
  const tags = languages?.length ? languages : language ? [language] : [];
  return normalizeLanguage(resolveLocaleFromLanguageTags(tags));
}

export function persistLanguage(language: AppLanguage) {
  persistLocalePreference(language);
}
