import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/character-sheet-examples/fantasy-ranger.webp",
  toolSlug: "ai-character-sheet-generator",
});

export default function CharacterSheetGeneratorPage() {
  return <MarketingToolPage toolSlug="ai-character-sheet-generator" />;
}
