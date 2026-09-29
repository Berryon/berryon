import {
  DEFAULT_LOCALE,
  getLocalizedPath,
  type MarketingLocale,
  stripLocaleFromPath,
} from "./i18n";
import { siteUrl } from "./routes";

export type PageMeta = {
  title: string;
  description: string;
  canonicalPath: string;
  locale?: MarketingLocale;
};

export function getCanonicalUrl(meta: PageMeta) {
  return siteUrl(getLocalizedPath(meta.canonicalPath, meta.locale ?? DEFAULT_LOCALE));
}

export type JsonLd = Record<string, unknown>;

export function createFaqJsonLd(faqs: ReadonlyArray<{ question: string; answer: string }>): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

const ORGANIZATION_ID = "https://berryon.art/#org";

export function createOrganizationJsonLd(): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: "Berryon",
    url: siteUrl("/"),
    logo: siteUrl("/web-app-manifest-512x512.png"),
  };
}

export function createWebSiteJsonLd(): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Berryon",
    url: siteUrl("/"),
    publisher: {
      "@id": ORGANIZATION_ID,
    },
  };
}

export function createBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>,
  locale: MarketingLocale = DEFAULT_LOCALE,
): JsonLd {
  const trail =
    items.length > 0 && stripLocaleFromPath(items[0].path) !== "/"
      ? [{ name: "Berryon", path: "/" }, ...items]
      : items;

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: siteUrl(getLocalizedPath(item.path, locale)),
    })),
  };
}
