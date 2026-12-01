import { bigHeadPhotoStyle } from "./style-cards";

export { bigHeadPhotoStyle } from "./style-cards";

import type { MarketingLocale } from "../lib/i18n";
import { bigHeadPhotoCopy } from "./locales/big-head-photo";
import type { MarketingPrompt, MarketingToolPage } from "./schemas";
import type { ToolPageExampleSection } from "./tool-page-examples";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const bigHeadPhotoSlug = "big-head-photo-maker";

// Every pair ships a licensed source photograph and the result the page's own recipe produced.
const photoExamples = [
  ["friends", bigHeadPhotoStyle.beforeSrc, bigHeadPhotoStyle.afterSrc],
  ["couple", "/big-head/couple-source.webp", "/big-head/couple-result.webp"],
  ["group", "/big-head/group-source.webp", "/big-head/group-result.webp"],
  ["coat", "/big-head/coat-source.webp", "/big-head/coat-result.webp"],
  ["tee", "/big-head/tee-source.webp", "/big-head/tee-result.webp"],
  ["field", "/big-head/field-source.webp", "/big-head/field-result.webp"],
  ["denim", "/big-head/denim-source.webp", "/big-head/denim-result.webp"],
  ["maroon", "/big-head/maroon-source.webp", "/big-head/maroon-result.webp"],
] as const;

export function getBigHeadPhotoPage(locale: MarketingLocale): MarketingToolPage {
  const copy = bigHeadPhotoCopy[locale];
  return {
    slug: bigHeadPhotoSlug,
    route: bigHeadPhotoStyle.route,
    title: copy.title,
    description: copy.intro,
    primaryKeyword: copy.name,
    heroMode: "reference-redraw",
    requiresReferenceImage: true,
    relatedTools: ["photo-to-cartoon", "ai-age-filter", "bald-filter"],
    promptPresetIds: ["big-head-small-body"],
    faqTitle: copy.gallery,
    faqBody: copy.galleryBody,
    faqs: copy.faqs.map(([question, answer]) => ({ question, answer })),
    seo: {
      title: `${copy.seoTitle} | Berryon`,
      description: copy.meta,
      canonicalPath: bigHeadPhotoStyle.route,
    },
  };
}

export function getBigHeadPhotoPreset(locale: MarketingLocale): MarketingPrompt {
  const copy = bigHeadPhotoCopy[locale];
  return {
    slug: "big-head-small-body",
    title: copy.name,
    description: copy.intro,
    prompt: "",
    recommendedModel: "gpt-image-2.5-flare",
    compatibleModels: ["gpt-image-2.5-flare"],
    mediaType: "image",
    category: ["ad-creative"],
    thumbnail: bigHeadPhotoStyle.afterSrc,
    featured: false,
    aspectRatio: "auto",
    suggestedParams: { aspectRatio: "auto", outputs: 1 },
  };
}

export function getBigHeadPhotoExamples(locale: MarketingLocale): ToolPageExampleSection {
  const copy = bigHeadPhotoCopy[locale];
  return {
    beforeLabel: copy.before,
    afterLabel: copy.after,
    title: copy.gallery,
    body: copy.galleryBody,
    eyebrow: "",
    examples: photoExamples.map(([key, beforeSrc, afterSrc]) => {
      const [title, beforeAlt, afterAlt, note] = copy[key];
      return {
        beforeSrc,
        afterSrc,
        beforeAlt,
        afterAlt,
        title,
        note,
        aspectRatio: "3 / 4",
      };
    }),
  };
}

export function getBigHeadPhotoSections(locale: MarketingLocale): ToolPageStandardSections {
  const copy = bigHeadPhotoCopy[locale];
  return {
    useCases: copy.useCases.map((item) => ({ title: item.title, body: item.body })),
    limits: copy.limits.map((item) => ({ title: item.title, body: item.body })),
    steps: copy.steps.map(([title, body]) => ({ title, body })),
  };
}
