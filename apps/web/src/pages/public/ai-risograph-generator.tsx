import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/risograph/watermelon-after.webp",
  toolSlug: "ai-risograph-generator",
});

export default function AiRisographGeneratorPage() {
  return <MarketingToolPage toolSlug="ai-risograph-generator" />;
}
