import {
  FixedImageOperationPage,
  type FixedImageOperationPageConfig,
} from "@/components/public/fixed-image-operation-page";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";

const canonicalPath = "/ai-background-remover";
export const config = {
  heroImage: "/ai-background-remover/samoyed-fur-original.webp",
  operation: "remove-background",
} satisfies FixedImageOperationPageConfig;

export const handle = { indexable: true };
export const meta = createMarketingToolPageMeta({
  imagePath: config.heroImage,
  toolSlug: canonicalPath.slice(1),
});

export default function AiBackgroundRemoverPage() {
  return <FixedImageOperationPage config={config} />;
}
