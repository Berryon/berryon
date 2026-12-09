import type { MarketingLocale } from "../../lib/i18n";

export type ModelProfileCopy = {
  /** Fact-led visible heading. Falls back to the profile name when omitted. */
  h1?: string;
  headline: string;
  summary: string;
  /** Optional SERP-sized meta description when `summary` is longer or shorter than snippet limits. */
  seoDescription?: string;
  capabilities: readonly { title: string; body: string }[];
  limits: string;
  useCases: readonly { title: string; body: string }[];
  workflow: readonly { title: string; body: string }[];
  faqs: readonly { question: string; answer: string }[];
};

export type ModelProfile = {
  slug: string;
  name: string;
  modelIds: readonly string[];
  /** Puts the example gallery ahead of the generator and drops the long prose sections. */
  layout?: "visual";
  copy: Record<MarketingLocale, ModelProfileCopy>;
  relatedSlugs: readonly string[];
  sources: readonly { title: string; href: string }[];
};
