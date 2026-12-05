import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/photo-to-oil-painting/example-1.webp",
  toolSlug: "photo-to-oil-painting",
});

export default function PhotoToOilPaintingPage() {
  return <MarketingToolPage toolSlug="photo-to-oil-painting" />;
}
