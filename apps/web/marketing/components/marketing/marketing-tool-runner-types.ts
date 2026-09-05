import type { componentCopy } from "../../data/locales/components";
import type { MarketingLocale } from "../../lib/i18n";

export type MarketingToolRunnerCopy =
  (typeof componentCopy)[MarketingLocale]["marketingToolRunner"];
