import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/bald-filter/result-01.webp",
  toolSlug: "bald-filter",
});

export default function BaldFilterPage() {
  return <MarketingToolPage toolSlug="bald-filter" />;
}
