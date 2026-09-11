import type { MarketingLocale } from "../../lib/i18n";

export type ModelProfileCopy = {
  headline: string;
  summary: string;
  capabilities: readonly { title: string; body: string }[];
  limits: string;
};

export type ModelProfile = {
  slug: string;
  name: string;
  modelIds: readonly string[];
  copy: Record<MarketingLocale, ModelProfileCopy>;
  sources: readonly { title: string; href: string }[];
};
