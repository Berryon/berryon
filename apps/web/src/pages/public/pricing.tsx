import {
  BERRYON_SUBSCRIPTION_PLANS,
  CREDIT_PACKAGES,
  getSubscriptionMonthlyPriceUsd,
} from "@repo/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { getLocalizedCanonical, getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { queryClient } from "@/lib/query-client";
import { common } from "@/locales/en/common";
import { publicMessages } from "@/locales/en/public";
import { common as zhCommon } from "@/locales/zh-CN/common";
import { publicMessages as zhPublicMessages } from "@/locales/zh-CN/public";
import { PricingPage } from "@/pages/pricing";
import { pageCopy } from "../../../marketing/data/locales/pages";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

const canonicalPath = "/pricing";
const englishPricingI18n = createInstance();
const chinesePricingI18n = createInstance();
await Promise.all([
  englishPricingI18n.init({
    defaultNS: "common",
    fallbackLng: "en",
    interpolation: { escapeValue: false },
    lng: "en",
    resources: { en: { common, public: publicMessages } },
  }),
  chinesePricingI18n.init({
    defaultNS: "common",
    fallbackLng: "zh-CN",
    interpolation: { escapeValue: false },
    lng: "zh-CN",
    resources: { "zh-CN": { common: zhCommon, public: zhPublicMessages } },
  }),
]);

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = pageCopy[getPublicLocale(args.location.pathname)].pricing;
  return createPublicPageMeta({
    canonicalPath,
    description: copy.seo.description,
    title: copy.seo.title,
  })(args);
};

export default function PublicPricingPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = pageCopy[locale].pricing;
  const pricingI18n = locale === "zh-CN" ? chinesePricingI18n : englishPricingI18n;
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Service",
    provider: { "@type": "Organization", name: "Berryon", url: SITE_BASE_URL },
    url: getLocalizedCanonical(canonicalPath, pathname),
    description: copy.jsonLdDescription,
    name: copy.jsonLdName,
    offers: [
      ...BERRYON_SUBSCRIPTION_PLANS.map((plan) => ({
        "@type": "Offer",
        availability: "https://schema.org/InStock",
        name: plan.id === "starter" ? "Starter" : `Pro · ${plan.monthlyCredits / 1000}K`,
        price: getSubscriptionMonthlyPriceUsd(plan, "monthly").toFixed(2),
        priceCurrency: "USD",
        url: getLocalizedCanonical(canonicalPath, pathname),
      })),
      ...CREDIT_PACKAGES.map((pack) => ({
        "@type": "Offer",
        availability: "https://schema.org/InStock",
        name: copy.packages[pack.id].name,
        price: (pack.price / 100).toFixed(2),
        priceCurrency: pack.currency.toUpperCase(),
        url: getLocalizedCanonical(canonicalPath, pathname),
      })),
    ],
  };

  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={pricingI18n}>
        <div className="min-h-screen text-foreground">
          <PublicHeader />
          <main id="main-content" tabIndex={-1} className="marketing-accent-glow public-pricing">
            <PricingPage />
          </main>
          <script
            type="application/ld+json"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: static trusted schema data
            dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
          />
          <PublicFooter />
        </div>
      </I18nextProvider>
    </QueryClientProvider>
  );
}
