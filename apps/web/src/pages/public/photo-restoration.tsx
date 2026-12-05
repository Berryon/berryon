import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/photo-restoration/result-01.webp",
  toolSlug: "photo-restoration",
});

export default function PhotoRestorationPage() {
  return <MarketingToolPage toolSlug="photo-restoration" />;
}
