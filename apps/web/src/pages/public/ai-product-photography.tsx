import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/ai-product-photography/result-01.webp",
  toolSlug: "ai-product-photography",
});

export default function AiProductPhotographyPage() {
  return <MarketingToolPage toolSlug="ai-product-photography" />;
}
