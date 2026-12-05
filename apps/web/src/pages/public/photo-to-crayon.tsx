import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/photo-to-crayon/example-1.webp",
  toolSlug: "photo-to-crayon",
});

export default function PhotoToCrayonPage() {
  return <MarketingToolPage toolSlug="photo-to-crayon" />;
}
