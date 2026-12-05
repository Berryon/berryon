import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/ai-watermark-remover/sneaker-proof-after.webp",
  toolSlug: "ai-watermark-remover",
});

export default function AiWatermarkRemoverPage() {
  return <MarketingToolPage toolSlug="ai-watermark-remover" />;
}
