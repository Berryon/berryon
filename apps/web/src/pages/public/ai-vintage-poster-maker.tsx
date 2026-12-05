import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/style-collection/vintage-after.webp",
  toolSlug: "ai-vintage-poster-maker",
});

export default function AiVintagePosterMakerPage() {
  return <MarketingToolPage toolSlug="ai-vintage-poster-maker" />;
}
