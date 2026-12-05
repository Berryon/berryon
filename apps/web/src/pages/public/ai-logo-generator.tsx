import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/tool-examples/logo-modular-after.svg",
  toolSlug: "ai-logo-generator",
});

export default function AiLogoGeneratorPage() {
  return <MarketingToolPage toolSlug="ai-logo-generator" />;
}
