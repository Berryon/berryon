import type { MarketingPrompt } from "../data/schemas";
import { getLocalizedPath, type MarketingLocale } from "./i18n";

export function getPromptLibraryPath() {
  return "/prompts";
}

export function getPromptDetailPath(prompt: MarketingPrompt) {
  return `${getPromptLibraryPath()}#prompt-grid-detail-${encodeURIComponent(prompt.slug)}`;
}

export function getLocalizedPromptDetailPath(prompt: MarketingPrompt, locale: MarketingLocale) {
  return getLocalizedPath(getPromptDetailPath(prompt), locale);
}
