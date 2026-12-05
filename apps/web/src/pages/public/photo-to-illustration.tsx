import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: "/photo-to-illustration/example-1.webp",
  toolSlug: "photo-to-illustration",
});

export default function PhotoToIllustrationPage() {
  return <MarketingToolPage toolSlug="photo-to-illustration" />;
}
