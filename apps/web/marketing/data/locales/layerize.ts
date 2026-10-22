import type { MarketingLocale } from "../../lib/i18n";
import { enImageLayerSeparatorCopy, enSeedreamLayerizeCopy } from "./layerize.en";
import { jaImageLayerSeparatorCopy, jaSeedreamLayerizeCopy } from "./layerize.ja";
import { koImageLayerSeparatorCopy, koSeedreamLayerizeCopy } from "./layerize.ko";
import { zhImageLayerSeparatorCopy, zhSeedreamLayerizeCopy } from "./layerize.zh-CN";

type Faq = {
  question: string;
  answer: string;
};

type NamedBody = {
  title: string;
  body: string;
};

export type ImageLayerSeparatorCopy = {
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  h1Lead: string;
  h1Accent: string;
  lede: string;
  primaryCta: string;
  secondaryCta: string;
  outputAriaLabel: string;
  outputs: readonly (readonly [string, string, string])[];
  stats: readonly (readonly [string, string, string])[];
  outputEyebrow: string;
  outputTitle: string;
  outputBody: string;
  whatEyebrow: string;
  whatTitle: string;
  whatItems: readonly (NamedBody & { linkHref?: string; linkLabel?: string })[];
  jobsEyebrow: string;
  jobsTitle: string;
  jobs: readonly (readonly [string, string])[];
  workflowEyebrow: string;
  workflowTitle: string;
  workflowBody: string;
  workflowSteps: readonly (readonly [string, string])[];
  workflowLinks: readonly { href: string; label: string }[];
  modelEyebrow: string;
  modelTitle: string;
  modelBody: string;
  modelCta: string;
  faqEyebrow: string;
  faqTitle: string;
  faqBody: string;
  faqChips: readonly string[];
  faqs: readonly Faq[];
  closeEyebrow: string;
  closeTitle: string;
  closeBody: string;
  closeCta: string;
};

export type SeedreamLayerizeCopy = {
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  h1Lead: string;
  h1Accent: string;
  ledeBefore: string;
  ledeLinkLabel: string;
  ledeAfter: string;
  primaryCta: string;
  secondaryCta: string;
  heroSourceLabel: string;
  heroLayersLabel: string;
  heroBackgroundLabel: string;
  proofHandoffEyebrow: string;
  proofHandoffTitle: string;
  proofHandoffBody: string;
  proofHandoffCta: string;
  factDetails: readonly (readonly [string, string, string])[];
  exampleNotes: {
    "watch-still-life": string;
    "creative-workspace": string;
    "great-wave": string;
    "apollo-11": string;
  };
  cardLabels: {
    background: string;
    finalHeading: string;
    finalLayers: string;
    moreLayers: string;
    original: string;
    separateLayers: string;
    source: string;
  };
  decomposeEyebrow: string;
  decomposeTitle: string;
  decomposeItems: readonly ({ number: string } & NamedBody)[];
  testsEyebrow: string;
  testsCountLabel: string;
  testsLayersLabel: string;
  testsBodyBefore: string;
  testsBodyAfter: string;
  limitsEyebrow: string;
  limitsTitle: string;
  limitsBody: string;
  limits: readonly NamedBody[];
  sourcesEyebrow: string;
  sourcesTitle: string;
  seedSourceTitle: string;
  seedSourceBody: string;
  apimartSourceTitle: string;
  apimartSourceBody: string;
  faqEyebrow: string;
  faqTitle: string;
  faqBody: string;
  faqChips: readonly string[];
  faqs: readonly Faq[];
  closeEyebrow: string;
  closeTitle: string;
  closeBody: string;
  closeCta: string;
};

export const imageLayerSeparatorCopy: Record<MarketingLocale, ImageLayerSeparatorCopy> = {
  en: enImageLayerSeparatorCopy,
  "zh-CN": zhImageLayerSeparatorCopy,
  ja: jaImageLayerSeparatorCopy,
  ko: koImageLayerSeparatorCopy,
};

export const seedreamLayerizeCopy: Record<MarketingLocale, SeedreamLayerizeCopy> = {
  en: enSeedreamLayerizeCopy,
  "zh-CN": zhSeedreamLayerizeCopy,
  ja: jaSeedreamLayerizeCopy,
  ko: koSeedreamLayerizeCopy,
};

export function getImageLayerSeparatorCopy(locale: MarketingLocale): ImageLayerSeparatorCopy {
  return imageLayerSeparatorCopy[locale];
}

export function getSeedreamLayerizeCopy(locale: MarketingLocale): SeedreamLayerizeCopy {
  return seedreamLayerizeCopy[locale];
}
