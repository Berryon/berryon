import { ROUTES } from "@/lib/routes";
import type { MarketingLocale } from "@/site/lib/i18n";

export interface GenerationsPage {
  href: string;
  linkLabel: Record<MarketingLocale, string>;
}

export const generationsPage: GenerationsPage | null = {
  href: ROUTES.HOME,
  linkLabel: {
    en: "See all your work",
    "zh-CN": "查看全部作品",
    ja: "すべての作品を見る",
    ko: "모든 작업 보기",
  },
};
