import type { MarketingLocale } from "../lib/i18n";
import type { BrowserImageToolPage } from "./browser-image-tools";
import { webpToJpgCopy } from "./locales/webp-to-jpg";

export function localizeBrowserImageToolPage(
  page: BrowserImageToolPage,
  locale: MarketingLocale,
): BrowserImageToolPage {
  if (page.id !== "webp-to-jpg") return page;
  const copy = webpToJpgCopy[locale];
  return {
    ...page,
    title: copy.title,
    shortTitle: copy.shortTitle,
    eyebrow: copy.eyebrow,
    description: copy.description,
    seo: copy.seo,
    inputHint: copy.inputHint,
    primaryAction: copy.primaryAction,
    examples: copy.examples,
    faqs: copy.faqs,
    proofs: copy.proofs,
    ui: copy.ui,
  };
}
