import type { MarketingLocale } from "../lib/i18n";
import type { ToolCategory } from "./tool-categories";
import { type DiscoveryTool, getHomeDiscoveryTools } from "./tool-discovery";

type HomeToolDiscoveryBucket = {
  featured: DiscoveryTool[];
  edit: DiscoveryTool[];
  style: DiscoveryTool[];
  design: DiscoveryTool[];
};

const HOME_DISCOVERY_LOCALES: readonly MarketingLocale[] = ["en", "zh-CN", "ja", "ko"];

export const homeToolDiscoveryData: Record<MarketingLocale, HomeToolDiscoveryBucket> =
  Object.fromEntries(
    HOME_DISCOVERY_LOCALES.map((locale) => [
      locale,
      {
        featured: getHomeDiscoveryTools(locale),
        edit: getHomeDiscoveryTools(locale, "edit"),
        style: getHomeDiscoveryTools(locale, "style"),
        design: getHomeDiscoveryTools(locale, "design"),
      },
    ]),
  ) as Record<MarketingLocale, HomeToolDiscoveryBucket>;

export function getPrecomputedHomeDiscoveryTools(
  locale: MarketingLocale,
  category?: ToolCategory,
): DiscoveryTool[] {
  const bucket = homeToolDiscoveryData[locale];
  return category ? bucket[category] : bucket.featured;
}
