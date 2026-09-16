import type { MetaFunction } from "react-router";
import { getToolPageBySlug } from "../../marketing/data";
import type { MarketingLocale } from "../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../marketing/lib/marketing-assets";
import { createPublicLocaleLinks, getLocalizedCanonical, getPublicLocale } from "./public-locale";

const SITE_URL = "https://berryon.art";

export function createPublicPageMeta({
  canonicalPath,
  availableLocales,
  description,
  imagePath,
  title,
}: {
  canonicalPath: string;
  availableLocales?: readonly MarketingLocale[];
  description: string;
  imagePath: string;
  title: string;
}): MetaFunction {
  const image = new URL(marketingAssetUrl(imagePath), SITE_URL).href;
  return ({ location }) => {
    const canonical = getLocalizedCanonical(canonicalPath, location.pathname);
    return [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Berryon" },
      { property: "og:url", content: canonical },
      { property: "og:image", content: image },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: image },
      ...createPublicLocaleLinks(canonicalPath, location.pathname, availableLocales),
    ];
  };
}

export function createMarketingToolPageMeta({
  imagePath,
  toolSlug,
}: {
  imagePath: string;
  toolSlug: string;
}): MetaFunction {
  return (args) => {
    const page = getToolPageBySlug(toolSlug, getPublicLocale(args.location.pathname));
    if (!page) return [];
    return createPublicPageMeta({
      canonicalPath: page.route,
      description: page.seo.description,
      imagePath,
      title: page.seo.title,
    })(args);
  };
}
