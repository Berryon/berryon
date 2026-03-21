import { type AppLanguage, DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY } from "./config";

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

  const storedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (storedLanguage && isSupportedLanguage(storedLanguage)) {
    return storedLanguage;
  }

  return normalizeLanguage(window.navigator.language);
}

export function persistLanguage(language: AppLanguage) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
}
