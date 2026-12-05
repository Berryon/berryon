import {
  FixedImageOperationPage,
  type FixedImageOperationPageConfig,
} from "@/components/public/fixed-image-operation-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

const canonicalPath = "/ai-image-upscaler";
export const config = {
  heroImage: "/tool-examples/upscaler-product-after.webp",
  operation: "upscale",
} satisfies FixedImageOperationPageConfig;

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: config.heroImage,
  toolSlug: canonicalPath.slice(1),
});

export default function AiImageUpscalerPage() {
  return <FixedImageOperationPage config={config} />;
}
