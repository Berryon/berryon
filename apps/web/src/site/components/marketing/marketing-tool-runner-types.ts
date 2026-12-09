import type { componentCopy } from "../../data/locales/components";
import type { MarketingLocale } from "../../lib/i18n";

export const futureArtTextRatios = ["1:1", "3:4", "16:9"] as const;
export type FutureArtTextRatio = (typeof futureArtTextRatios)[number];

export type MarketingToolRunnerCopy =
  (typeof componentCopy)[MarketingLocale]["marketingToolRunner"];
