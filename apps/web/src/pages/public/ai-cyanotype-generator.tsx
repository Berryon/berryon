import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/cyanotype/lace-after.webp",
  toolSlug: "ai-cyanotype-generator",
});

export default function AiCyanotypeGeneratorPage() {
  return <MarketingToolPage toolSlug="ai-cyanotype-generator" />;
}
