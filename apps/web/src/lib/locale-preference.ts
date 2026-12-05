import {
  isMarketingLocale,
  LOCALE_PREFERENCE_COOKIE_NAME,
  LOCALE_PREFERENCE_STORAGE_KEY,
  type MarketingLocale,
} from "../../marketing/lib/i18n";
import { LANGUAGE_STORAGE_KEY } from "../i18n/config";

export function readLocalePreference(): MarketingLocale | undefined {
  if (typeof window === "undefined") return undefined;

  try {
    const stored = window.localStorage.getItem(LOCALE_PREFERENCE_STORAGE_KEY);
    if (stored && isMarketingLocale(stored)) return stored;
  } catch {
    // Fall back to the cookie when local storage is unavailable.
  }

  try {
    const cookie = document.cookie
      .split(";")
      .map((entry) => entry.trim())
      .find((entry) => entry.startsWith(`${LOCALE_PREFERENCE_COOKIE_NAME}=`));
    const locale = cookie && decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1));
    if (locale && isMarketingLocale(locale)) return locale;
  } catch {
    // Ignore blocked cookies and malformed values.
  }

  try {
    const legacy = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (legacy === "en" || legacy === "zh-CN") return legacy;
  } catch {
    // Browser language remains available when persistence is blocked.
  }
  return undefined;
}

export function persistLocalePreference(locale: MarketingLocale) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCALE_PREFERENCE_STORAGE_KEY, locale);
  } catch {
    // The cookie can still preserve the explicit choice.
  }
  try {
    document.cookie = `${LOCALE_PREFERENCE_COOKIE_NAME}=${encodeURIComponent(locale)}; Path=/; Max-Age=31536000; SameSite=Lax`;
  } catch {
    // Changing the language must still work when persistence is blocked.
  }
}
