import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/etching/owl-after.webp",
  toolSlug: "ai-etching-generator",
});

export default function AiEtchingGeneratorPage() {
  return <MarketingToolPage toolSlug="ai-etching-generator" />;
}
