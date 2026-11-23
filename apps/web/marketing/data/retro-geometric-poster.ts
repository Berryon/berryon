import type { MarketingLocale } from "../lib/i18n";
import { retroPosterCopy } from "./locales/retro-geometric-poster";
import type { MarketingPrompt, MarketingToolPage } from "./schemas";
import type { ToolPageExampleSection } from "./tool-page-examples";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const retroPosterSlug = "retro-geometric-poster-maker";
const marketSource = "/retro-geometric/market-source.webp";
const marketPoster = "/retro-geometric/market-poster.webp";

function styleCopy(locale: MarketingLocale) {
  const copy = retroPosterCopy[locale];
  return [copy.name, copy.intro] as const;
}

export const retroPosterStyle = {
  id: "retro-geometric-poster",
  route: "/retro-geometric-poster-maker",
  beforeSrc: marketSource,
  afterSrc: marketPoster,
  position: "50% 50%",
  requiresPhoto: true,
  photographer: "Zhen Yao",
  sourceUrl:
    "https://unsplash.com/photos/a-person-selects-oranges-from-a-crate-at-a-market-4ulij6xSZAU",
  copy: {
    en: styleCopy("en"),
    "zh-CN": styleCopy("zh-CN"),
    ja: styleCopy("ja"),
    ko: styleCopy("ko"),
  },
} as const;

export function getRetroPosterPage(locale: MarketingLocale): MarketingToolPage {
  const copy = retroPosterCopy[locale];
  return {
    slug: retroPosterSlug,
    route: retroPosterStyle.route,
    title: copy.title,
    description: copy.intro,
    primaryKeyword: copy.name,
    heroMode: "reference-redraw",
    requiresReferenceImage: true,
    relatedTools: ["ai-vintage-poster-maker", "ai-risograph-generator", "cut-paper-collage-maker"],
    promptPresetIds: ["retro-geometric-poster"],
    faqTitle: copy.faqTitle,
    faqBody: copy.faqBody,
    faqs: copy.faqs.map(([question, answer]) => ({ question, answer })),
    seo: {
      title: `${copy.seoTitle} | Berryon`,
      description: copy.meta,
      canonicalPath: retroPosterStyle.route,
    },
  };
}

export function getRetroPosterPreset(locale: MarketingLocale): MarketingPrompt {
  const copy = retroPosterCopy[locale];
  return {
    slug: "retro-geometric-poster",
    title: copy.name,
    description: copy.intro,
    prompt: "",
    recommendedModel: "gpt-image-2.5-flare",
    compatibleModels: ["gpt-image-2.5-flare"],
    mediaType: "image",
    category: ["ad-creative"],
    thumbnail: marketPoster,
    featured: false,
    aspectRatio: "3 / 4",
    suggestedParams: { aspectRatio: "3:4", outputs: 1 },
  };
}

export function getRetroPosterExamples(locale: MarketingLocale): ToolPageExampleSection {
  const copy = retroPosterCopy[locale];
  return {
    beforeLabel: copy.before,
    afterLabel: copy.after,
    title: copy.gallery,
    body: copy.galleryBody,
    eyebrow: "",
    examples: [
      { beforeSrc: marketSource, afterSrc: marketPoster, copy: copy.market },
      {
        beforeSrc: "/retro-geometric/coast-source.webp",
        afterSrc: "/retro-geometric/coast-poster.webp",
        copy: copy.coast,
      },
    ].map(({ beforeSrc, afterSrc, copy: [title, beforeAlt, afterAlt, note] }) => ({
      beforeSrc,
      afterSrc,
      beforeAlt,
      afterAlt,
      title,
      note,
      aspectRatio: "3 / 4",
    })),
  };
}

export function getRetroPosterSections(locale: MarketingLocale): ToolPageStandardSections {
  const copy = retroPosterCopy[locale];
  return {
    useCases: copy.useCases.map((item) => ({ title: item.title, body: item.body })),
    limits: copy.limits.map((item) => ({ title: item.title, body: item.body })),
    steps: copy.steps.map(([title, body]) => ({ title, body })),
  };
}
