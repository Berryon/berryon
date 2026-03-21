export const SUPPORTED_LANGUAGES = ["en", "zh-CN"] as const;

export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: AppLanguage = "en";
export const FALLBACK_LANGUAGE: AppLanguage = "en";
export const LANGUAGE_STORAGE_KEY = "berryon.language";
