import { isValidElement, type ReactNode } from "react";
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
import { GoogleAnalytics } from "./components/analytics/google-analytics";
import { GoogleOneTapPrompt } from "./components/auth/google-one-tap-prompt";
import "./index.css";
import "./marketing.css";
import { i18n, i18nReady } from "./i18n";
import { getDocumentLanguage } from "./lib/public-locale";
import { ThemeProvider } from "./providers/theme-provider";

export async function loader() {
  await i18nReady;
  return null;
}

export const meta: MetaFunction = ({ matches }) => {
  const isIndexable = matches.some(
    (match) => (match.handle as { indexable?: boolean } | undefined)?.indexable,
  );
  if (isIndexable) return [];

  const description =
    "Berryon is a professional AI-powered creative canvas. Generate images and video, compare directions, and refine everything in one spatial workspace.";
  const socialDescription =
    "Generate images and video, compare directions, and refine everything in one spatial workspace.";
  const socialImage = "https://berryon.art/assets/og-image.png";
  return [
    { title: "Berryon — AI Canvas for Designers" },
    { name: "description", content: description },
    { name: "robots", content: "noindex,nofollow" },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "Berryon" },
    { property: "og:title", content: "Berryon — AI Creative Canvas" },
    { property: "og:description", content: socialDescription },
    { property: "og:url", content: "https://berryon.art/app" },
    { property: "og:image", content: socialImage },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    {
      property: "og:image:alt",
      content: "Berryon AI creative canvas with generated visual cards and editing tools",
    },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: "Berryon — AI Creative Canvas" },
    { name: "twitter:description", content: socialDescription },
    { name: "twitter:image", content: socialImage },
    {
      name: "twitter:image:alt",
      content: "Berryon AI creative canvas with generated visual cards and editing tools",
    },
  ];
};

export function Layout({ children }: { children: ReactNode }) {
  const pathname = useLocation().pathname;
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
  return (
    <html
      lang={locale}
      className={isMarketing ? "marketing" : "dark"}
      style={{ colorScheme: isMarketing ? "light" : "dark" }}
    >
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="theme-color" content={isMarketing ? "#F7F6F4" : "#09090B"} />
        {isMarketing ? (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
            <link
              rel="stylesheet"
              href="https://fonts.googleapis.com/css2?family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&display=swap"
            />
          </>
        ) : null}
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link
          rel="preload"
          href="/fonts/inter-variable.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <Meta />
        <Links />
        <GoogleAnalytics />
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
  return (
    <output
      className="fixed inset-0 z-50 flex items-center justify-center bg-background"
      aria-label="Loading Berryon"
    >
      <div className="berryon-loader-fallback" aria-hidden={true} />
    </output>
  );
}

export default function Root() {
  return (
    <ThemeProvider>
      <Toaster position="top-right" richColors closeButton />
      <GoogleOneTapPrompt />
      <Outlet />
    </ThemeProvider>
  );
}
