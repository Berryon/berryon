import type { MarketingLocale } from "../../lib/i18n";
import { enSeedance25Copy } from "./seedance-2-5.en";
import { zhSeedance25Copy } from "./seedance-2-5.zh-CN";

type Faq = {
  question: string;
  answer: string;
};

export type Seedance25Copy = {
  seoTitle: string;
  seoDescription: string;
  h1: string;
  eyebrow: string;
  lede: string;
  primaryCta: string;
  secondaryCta: string;
  factsEyebrow: string;
  factsTitle: string;
  factsBody: string;
  facts: readonly { title: string; body: string }[];
  sourcesEyebrow: string;
  sourcesTitle: string;
  sourcesBody: string;
  sources: readonly { href: string; label: string; description: string }[];
  tableEyebrow: string;
  tableTitle: string;
  tableCaption: string;
  tableHead: readonly string[];
  tableRows: readonly (readonly string[])[];
  tableNote: string;
  whenEyebrow: string;
  whenTitle: string;
  whenBody: string;
  whenBerryonTitle: string;
  whenBerryon: readonly string[];
  whenOfficialTitle: string;
  whenOfficial: readonly string[];
  relatedTitle: string;
  relatedLinks: readonly { href: string; label: string }[];
  faqEyebrow: string;
  faqTitle: string;
  faqBody: string;
  faqChips: readonly string[];
  faqs: readonly Faq[];
  closeEyebrow: string;
  closeTitle: string;
  closeBody: string;
};

export const seedance25Copy: Record<"en" | "zh-CN", Seedance25Copy> = {
  en: enSeedance25Copy,
  "zh-CN": zhSeedance25Copy,
};

export const seedance25PageLocales = ["en", "zh-CN"] as const satisfies readonly MarketingLocale[];

export function getSeedance25Copy(locale: MarketingLocale): Seedance25Copy {
  if (locale === "zh-CN") {
    return seedance25Copy["zh-CN"];
  }

  return seedance25Copy.en;
}
