import type { MetaFunction } from "react-router";
import { getToolPageBySlug } from "../../marketing/data";
import type { MarketingLocale } from "../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../marketing/lib/marketing-assets";
import { SITE_BASE_URL as SITE_URL } from "../../marketing/lib/routes";
import { createPublicLocaleLinks, getLocalizedCanonical, getPublicLocale } from "./public-locale";
import { getDefaultSocialImageMeta } from "./public-social-meta";

export function createPublicPageMeta({
  canonicalPath,
  availableLocales,
  description,
  imagePath,
  includeAlternateLinks = true,
  socialDescription,
  title,
}: {
  canonicalPath: string;
  availableLocales?: readonly MarketingLocale[];
  description: string;
  imagePath?: string;
  includeAlternateLinks?: boolean;
  socialDescription?: string;
  title: string;
}): MetaFunction {
  return ({ location }) => {
    const canonical = getLocalizedCanonical(canonicalPath, location.pathname);
    const locale = getPublicLocale(location.pathname);
    const image = imagePath ? new URL(marketingAssetUrl(imagePath), SITE_URL).href : undefined;
    const social = socialDescription ?? description;
    return [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: social },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Berryon" },
      { property: "og:url", content: canonical },
      ...(image ? [{ property: "og:image", content: image }] : getDefaultSocialImageMeta(locale)),
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: social },
      ...(image ? [{ name: "twitter:image", content: image }] : []),
      ...(includeAlternateLinks
        ? createPublicLocaleLinks(canonicalPath, location.pathname, availableLocales)
        : [{ tagName: "link" as const, rel: "canonical", href: canonical }]),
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
