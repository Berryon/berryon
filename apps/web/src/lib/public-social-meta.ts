import type { MetaDescriptor } from "react-router";
import { commonCopy } from "../../marketing/data/locales/common";
import type { MarketingLocale } from "../../marketing/lib/i18n";
import { siteUrl } from "../../marketing/lib/routes";

export function getDefaultSocialImageMeta(locale: MarketingLocale = "en"): MetaDescriptor[] {
  const image = siteUrl(`/assets/og/canvas-agent-v1-${locale}.png`);
  const alt = commonCopy[locale].socialImageAlt;
  return [
    {
      property: "og:locale",
      content: { en: "en_US", "zh-CN": "zh_CN", ja: "ja_JP", ko: "ko_KR" }[locale],
    },
    { property: "og:image", content: image },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:type", content: "image/png" },
    { property: "og:image:alt", content: alt },
    { name: "twitter:image", content: image },
    { name: "twitter:image:alt", content: alt },
  ];
}
