import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/80s-style/portrait-after.webp",
  toolSlug: "ai-80s-style",
});

export default function Ai80sStylePage() {
  return <MarketingToolPage toolSlug="ai-80s-style" />;
}
