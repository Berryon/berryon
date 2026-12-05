import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";
import { retroPosterSlug, retroPosterStyle } from "../../../marketing/data/retro-geometric-poster";

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  toolSlug: retroPosterSlug,
  imagePath: retroPosterStyle.afterSrc,
});

export default function RetroGeometricPosterPage() {
  return <MarketingToolPage toolSlug={retroPosterSlug} />;
}
