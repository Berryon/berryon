import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";
import { futureArtSlug, futureArtStyle } from "../../../marketing/data/future-art";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  toolSlug: futureArtSlug,
  imagePath: futureArtStyle.afterSrc,
});

export default function FutureArtPage() {
  return <MarketingToolPage toolSlug={futureArtSlug} />;
}
