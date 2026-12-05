import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/woodcut/lighthouse-after.webp",
  toolSlug: "ai-woodcut-generator",
});

export default function AiWoodcutGeneratorPage() {
  return <MarketingToolPage toolSlug="ai-woodcut-generator" />;
}
