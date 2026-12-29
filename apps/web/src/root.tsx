import {
  Fragment,
  isValidElement,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useState,
} from "react";
import {
  Links,
  Meta,
  type MetaFunction,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useMatches,
} from "react-router";
import { Toaster } from "sonner";
import { siteUrl } from "@/site/lib/routes";
import interFontUrl from "./assets/fonts/inter-variable.woff2?url";
import { AccountSignUpAnalytics } from "./components/analytics/account-signup-analytics";
import { GoogleAnalytics } from "./components/analytics/google-analytics";
import { SentryUserSync } from "./components/analytics/sentry-user-sync";
import { GoogleOneTapPrompt } from "./components/auth/google-one-tap-prompt";
import { PaymentDialogLoading } from "./components/common/payment-dialog-loading";
import { DesktopAccountGate } from "./components/desktop/desktop-account-gate";
import { LoadingScreen } from "./components/loading-screen";
import "./index.css";
import "./marketing.css";
import { productListingMeta } from "@/site/data/locales/listing-meta";
import { i18n, i18nReady } from "./i18n";
import { normalizeLanguage } from "./i18n/language";
import { getCheckoutReturnState } from "./lib/checkout-return";
import { usePricingTariffsBootstrap } from "./lib/pricing-tariffs-client";
import { getDocumentLanguage, getPublicLocale } from "./lib/public-locale";
import { getDefaultSocialImageMeta } from "./lib/public-social-meta";
import { isReviewUrl } from "./lib/review-url-privacy";
import { common } from "./locales/en/common";
import { ThemeProvider } from "./providers/theme-provider";
import { useRechargeStore } from "./stores/use-recharge-store";

const PublicPaymentDialogs = lazy(() =>
  import("./components/common/public-payment-dialogs").then((module) => ({
    default: module.PublicPaymentDialogs,
  })),
);

const IS_SELF_HOST = import.meta.env?.VITE_SELF_HOST_MODE === "true";
const AccountGate = import.meta.env?.VITE_DESKTOP_MODE === "true" ? DesktopAccountGate : Fragment;

export async function loader() {
  await i18nReady;
  return null;
}

export const meta: MetaFunction = ({ matches }) => {
  const isIndexable = matches.some(
    (match) => (match.handle as { indexable?: boolean } | undefined)?.indexable,
  );
  if (isIndexable) return [];

  const { title, description, socialDescription } = productListingMeta.en;
  return [
    { title },
    { name: "description", content: description },
    { name: "robots", content: "noindex,nofollow" },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "Berryon" },
    { property: "og:title", content: title },
    { property: "og:description", content: socialDescription },
    { property: "og:url", content: siteUrl("/app") },
    ...getDefaultSocialImageMeta(),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: socialDescription },
  ];
};

const MARKETING_SERIF_FONT_URL =
  "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400;500;600;700&family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&display=swap";

export function Layout({ children }: { children: ReactNode }) {
  const pathname = useLocation().pathname;
  const isReview = isReviewUrl(pathname);
  const locale = getDocumentLanguage(pathname, i18n.resolvedLanguage ?? "en");
  const matches = useMatches();
  // The SPA fallback is rendered at "/" during the build, but belongs to the app.
  const isFallback = isValidElement(children) && children.type === HydrateFallback;
  const isMarketing =
    !isFallback &&
    matches.some((match) => {
      const handle = match.handle as { indexable?: boolean; marketing?: boolean } | undefined;
      return handle?.indexable || handle?.marketing;
    });
  const [marketingFontActive, setMarketingFontActive] = useState(false);

  useEffect(() => {
    if (isMarketing) setMarketingFontActive(true);
  }, [isMarketing]);
  return (
    <html
      lang={locale}
      className={isMarketing ? "marketing" : "dark"}
      style={{ colorScheme: isMarketing ? "light" : "dark" }}
    >
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        {isReview || isFallback ? <meta name="referrer" content="no-referrer" /> : null}
        <meta name="theme-color" content={isMarketing ? "#F7F6F4" : "#09090B"} />
        {IS_SELF_HOST ? null : (
          <link rel="preconnect" href="https://assets.berryon.ai" crossOrigin="anonymous" />
        )}
        {(isMarketing || pathname === "/login") && (
          <link rel="preconnect" href="https://challenges.cloudflare.com" />
        )}
        {isMarketing ? (
          <>
            <link rel="preconnect" href="https://img.berryon.ai" />
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
            <link rel="preload" as="style" href={MARKETING_SERIF_FONT_URL} />
            <link
              rel="stylesheet"
              href={MARKETING_SERIF_FONT_URL}
              media={marketingFontActive ? "all" : "print"}
            />
            <noscript>
              <link rel="stylesheet" href={MARKETING_SERIF_FONT_URL} />
            </noscript>
          </>
        ) : (
          <>
            {IS_SELF_HOST ? null : (
              <>
                <link rel="preconnect" href="https://api.berryon.ai" crossOrigin="anonymous" />
                <link rel="preconnect" href="https://cdn.berryon.ai" />
              </>
            )}
            <link
              rel="preload"
              href={interFontUrl}
              as="font"
              type="font/woff2"
              crossOrigin="anonymous"
            />
          </>
        )}
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <Meta />
        <Links crossOrigin="anonymous" />
        {isFallback ? null : <GoogleAnalytics disabled={isReview} />}
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export function HydrateFallback() {
  // SPA fallback HTML is shared by all browser languages until hydration finishes.
  return <LoadingScreen label={common.status.loaderLabel} />;
}

function PricingTariffsBootstrap() {
  usePricingTariffsBootstrap();
  return null;
}

export default function Root() {
  const matches = useMatches();
  const location = useLocation();
  const rechargeOpen = useRechargeStore((state) => state.isOpen);
  const isMarketing = matches.some((match) => {
    const handle = match.handle as { indexable?: boolean; marketing?: boolean } | undefined;
    return handle?.indexable || handle?.marketing;
  });
  const showPaymentDialogs =
    isMarketing && (rechargeOpen || Boolean(getCheckoutReturnState(location.search)));
  return (
    <ThemeProvider>
      <Toaster position="top-right" richColors closeButton />
      <AccountGate>
        <PricingTariffsBootstrap />
        <GoogleOneTapPrompt />
        <SentryUserSync />
        <AccountSignUpAnalytics />
        <Outlet />
        {showPaymentDialogs ? (
          <Suspense
            fallback={
              <PaymentDialogLoading
                language={normalizeLanguage(getPublicLocale(location.pathname))}
              />
            }
          >
            <PublicPaymentDialogs />
          </Suspense>
        ) : null}
      </AccountGate>
    </ThemeProvider>
  );
}
