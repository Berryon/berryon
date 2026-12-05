import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/silkscreen/guitar-after.webp",
  toolSlug: "ai-silkscreen-generator",
});

export default function AiSilkscreenGeneratorPage() {
  return <MarketingToolPage toolSlug="ai-silkscreen-generator" />;
}
