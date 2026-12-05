import type { MarketingLocale } from "../../lib/i18n";
import type { GptVsNanoBriefId } from "../gpt-vs-nano-proofs";
import { enGptImage2VsNanoBanana2Copy } from "./gpt-image-2-vs-nano-banana-2.en";
import { zhGptImage2VsNanoBanana2Copy } from "./gpt-image-2-vs-nano-banana-2.zh-CN";

type Faq = {
  question: string;
  answer: string;
};

export type ComparisonPairCopy = {
  title: string;
  brief: string;
  gptAlt: string;
  nanoAlt: string;
  gptObservation: string;
  nanoObservation: string;
};

export type GptImage2VsNanoBanana2Copy = {
  seoTitle: string;
  seoDescription: string;
  socialAlt: string;
  h1: string;
  eyebrow: string;
  lede: string;
  modelGpt: string;
  modelNano: string;
  pairs: Record<GptVsNanoBriefId, ComparisonPairCopy>;
  proofNote: string;
  proofOpen: string;
  primaryCta: string;
  secondaryGptCta: string;
  secondaryNanoCta: string;
  tableEyebrow: string;
  tableTitle: string;
  tableCaption: string;
  tableHead: readonly string[];
  tableRows: readonly (readonly string[])[];
  tableNote: string;
  sourcesEyebrow: string;
  sourcesTitle: string;
  sourcesBody: string;
  sources: readonly { href: string; label: string; description: string }[];
  limitsEyebrow: string;
  limitsTitle: string;
  gptLimitsTitle: string;
  gptLimits: readonly string[];
  nanoLimitsTitle: string;
  nanoLimits: readonly string[];
  relatedTitle: string;
  relatedLinks: readonly { href: string; label: string }[];
  faqEyebrow: string;
  faqTitle: string;
  faqBody: string;
  faqs: readonly Faq[];
  closeEyebrow: string;
  closeTitle: string;
  closeBody: string;
};

export const gptImage2VsNanoBanana2Copy: Record<"en" | "zh-CN", GptImage2VsNanoBanana2Copy> = {
  en: enGptImage2VsNanoBanana2Copy,
  "zh-CN": zhGptImage2VsNanoBanana2Copy,
};

export const comparisonPageLocales = ["en", "zh-CN"] as const satisfies readonly MarketingLocale[];

export function getGptImage2VsNanoBanana2Copy(locale: MarketingLocale): GptImage2VsNanoBanana2Copy {
  if (locale === "zh-CN") {
    return gptImage2VsNanoBanana2Copy["zh-CN"];
  }

  return gptImage2VsNanoBanana2Copy.en;
}
