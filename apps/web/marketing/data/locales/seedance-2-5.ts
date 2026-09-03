import type { MarketingLocale } from "../../lib/i18n";
import { enSeedance25Copy } from "./seedance-2-5.en";
import { zhSeedance25Copy } from "./seedance-2-5.zh-CN";

type Faq = {
  question: string;
  answer: string;
};

export const SEEDANCE_25_OFFICIAL_VIDEO =
  "https://lf3-static.bytednsdoc.com/obj/eden-cn/lapzild-tss/ljhwZthlaukjlkulzlp/user-upload/4xfa4ms8egv8p.mp4";
export const SEEDANCE_25_OFFICIAL_POSTER = "/spreads/real/seedance-2-5-official-one-take.webp";
export const SEEDANCE_20_BERRYON_VIDEO = "/spreads/real/cinematic-motion-test.mp4";
export const SEEDANCE_20_BERRYON_POSTER = "/spreads/real/seedance-2-0-berryon.webp";

export type Seedance25Copy = {
  seoTitle: string;
  seoDescription: string;
  h1: string;
  eyebrow: string;
  lede: string;
  primaryCta: string;
  secondaryCta: string;
  officialEyebrow: string;
  officialCaption: string;
  officialMeta: string;
  berryonEyebrow: string;
  berryonCaption: string;
  berryonMeta: string;
  sourcesEyebrow: string;
  sourcesTitle: string;
  sources: readonly { href: string; label: string; description: string }[];
  tableEyebrow: string;
  tableTitle: string;
  tableCaption: string;
  tableHead: readonly string[];
  tableRows: readonly (readonly string[])[];
  tableNote: string;
  relatedTitle: string;
  relatedLinks: readonly { href: string; label: string }[];
  faqEyebrow: string;
  faqTitle: string;
  faqBody: string;
  faqChips: readonly string[];
  faqs: readonly Faq[];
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
