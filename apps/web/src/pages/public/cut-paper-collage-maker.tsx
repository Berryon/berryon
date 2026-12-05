import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/style-collection/collage-after.webp",
  toolSlug: "cut-paper-collage-maker",
});

export default function CutPaperCollageMakerPage() {
  return <MarketingToolPage toolSlug="cut-paper-collage-maker" />;
}
