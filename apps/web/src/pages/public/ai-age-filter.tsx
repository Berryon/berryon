import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/ai-age-filter/portrait-older.webp",
  toolSlug: "ai-age-filter",
});

export default function AiAgeFilterPage() {
  return <MarketingToolPage toolSlug="ai-age-filter" />;
}
