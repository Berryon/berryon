import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/buzz-cut-filter/result-01.webp",
  toolSlug: "buzz-cut-filter",
});

export default function BuzzCutFilterPage() {
  return <MarketingToolPage toolSlug="buzz-cut-filter" />;
}
