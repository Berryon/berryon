import type { MarketingLocale } from "@/site/lib/i18n";

export interface GenerationsPage {
  href: string;
  linkLabel: Record<MarketingLocale, string>;
}

export const generationsPage: GenerationsPage | null = null;
