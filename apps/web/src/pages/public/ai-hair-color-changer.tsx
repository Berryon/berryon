import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/ai-hair-color-changer/result-01.webp",
  toolSlug: "ai-hair-color-changer",
});

export default function AiHairColorChangerPage() {
  return <MarketingToolPage toolSlug="ai-hair-color-changer" />;
}
