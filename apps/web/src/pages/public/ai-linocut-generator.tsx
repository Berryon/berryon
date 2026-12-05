import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/linocut/fox-after.webp",
  toolSlug: "ai-linocut-generator",
});

export default function AiLinocutGeneratorPage() {
  return <MarketingToolPage toolSlug="ai-linocut-generator" />;
}
