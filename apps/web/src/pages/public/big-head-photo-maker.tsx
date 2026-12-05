import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";
import { bigHeadPhotoSlug, bigHeadPhotoStyle } from "../../../marketing/data/big-head-photo";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  toolSlug: bigHeadPhotoSlug,
  imagePath: bigHeadPhotoStyle.afterSrc,
});

export default function BigHeadPhotoMakerPage() {
  return <MarketingToolPage toolSlug={bigHeadPhotoSlug} />;
}
