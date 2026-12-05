import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/stipple/portrait-after.webp",
  toolSlug: "ai-stipple-generator",
});

export default function AiStippleGeneratorPage() {
  return <MarketingToolPage toolSlug="ai-stipple-generator" />;
}
