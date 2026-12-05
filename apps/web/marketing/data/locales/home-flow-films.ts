import type { MarketingLocale } from "../../lib/i18n";

export const homeFlowFilmsCopy = {
  en: {
    eyebrow: "Motion",
    heading: "Made with Berryon Flow",
    titles: { "amber-study": "Amber Study", "last-tram": "Last Tram" },
  },
  "zh-CN": {
    eyebrow: "动态影像",
    heading: "用 Berryon Flow 制作的短片",
    titles: { "amber-study": "琥珀习作", "last-tram": "末班电车" },
  },
  ja: {
    eyebrow: "モーション",
    heading: "Berryon Flowで制作した短編映像",
    titles: { "amber-study": "琥珀の習作", "last-tram": "最後のトラム" },
  },
  ko: {
    eyebrow: "모션",
    heading: "Berryon Flow로 만든 단편 영상",
    titles: { "amber-study": "호박빛 습작", "last-tram": "마지막 트램" },
  },
} as const satisfies Record<
  MarketingLocale,
  { eyebrow: string; heading: string; titles: Record<string, string> }
>;
