import { type MetaFunction, useLocation } from "react-router";
import { MarketingToolPage } from "@/components/public/marketing-tool-page";
import { getPublicRoute } from "@/lib/public-locale";
import { createMarketingToolPageMeta } from "@/lib/public-page-meta";
import { designStyleCollection } from "../../../marketing/data/design-style-collection";

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const route = getPublicRoute(args.location.pathname);
  const style = designStyleCollection.find((item) => item.route === route && item.kind === "ai");
  if (!style) return [];
  // Large result previews matter for image-intent queries such as "ドリームコア 画像".
  return [
    ...(createMarketingToolPageMeta({ toolSlug: style.route.slice(1), imagePath: style.afterSrc })(
      args,
    ) ?? []),
    { name: "robots", content: "max-image-preview:large" },
  ];
};

export default function DesignStylePage() {
  const slug = getPublicRoute(useLocation().pathname).slice(1);
  return <MarketingToolPage toolSlug={slug} />;
}
