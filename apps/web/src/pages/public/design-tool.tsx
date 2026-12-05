import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { DesignStyleGallery } from "@/components/public/design-style-gallery";
import { StyleCollectionLink } from "@/components/public/style-collection-link";
import { Button } from "@/components/ui/button";
import {
  createPublicLocaleLinks,
  getLocalizedCanonical,
  getPublicLocale,
  getPublicRoute,
} from "@/lib/public-locale";
import { getDefaultSocialImageMeta } from "@/lib/public-social-meta";
import { DesignToolWorkbench } from "../../../marketing/components/marketing/DesignToolWorkbench";
import { designToolCopy, getDesignToolPageByRoute } from "../../../marketing/data/design-tools";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { trackMarketingToolEvent } from "../../../marketing/lib/marketing-analytics";

export const handle = { indexable: true };

export const meta: MetaFunction = ({ location }) => {
  const page = getDesignToolPageByRoute(getPublicRoute(location.pathname));
  if (!page) return [];
  const locale = getPublicLocale(location.pathname);
  const copy = designToolCopy[locale].pages[page.kind];
  const canonical = getLocalizedCanonical(page.route, location.pathname);
  return [
    { title: copy.seoTitle },
    { name: "description", content: copy.seoDescription },
    { property: "og:title", content: copy.seoTitle },
    { property: "og:description", content: copy.seoDescription },
    { property: "og:type", content: "website" },
    { property: "og:url", content: canonical },
    ...getDefaultSocialImageMeta(locale),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: copy.seoTitle },
    { name: "twitter:description", content: copy.seoDescription },
    ...createPublicLocaleLinks(page.route, location.pathname),
  ];
};

export default function DesignToolRoute() {
  const { pathname } = useLocation();
  const page = getDesignToolPageByRoute(getPublicRoute(pathname));
  const locale = getPublicLocale(pathname);
  if (!page) return null;
  const copy = designToolCopy[locale];
  const content = copy.pages[page.kind];
  const track = (event: string, source: string) =>
    trackMarketingToolEvent(event, { toolSlug: page.route.slice(1), locale, source });

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <StyleCollectionLink locale={locale} route={page.route} />
        <section className="mx-auto grid w-full max-w-[88rem] gap-10 px-4 pb-12 pt-14 md:px-6 md:pt-20 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-center">
          <div>
            <p className="text-xs font-bold tracking-[0.22em] text-muted-foreground">
              {content.eyebrow}
            </p>
            <h1 className="mt-5 max-w-3xl text-5xl font-semibold leading-[0.98] tracking-tight md:text-7xl">
              {content.title}
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-muted-foreground">
              {content.description}
            </p>
            <Button
              className="mt-8"
              onClick={() => {
                document.getElementById("design-tool-example")?.click();
                document.getElementById("create")?.scrollIntoView({ behavior: "smooth" });
              }}
              size="lg"
              type="button"
            >
              {copy.ui.exampleButton}
            </Button>
            <p className="mt-4 text-xs text-muted-foreground">{copy.ui.localNote}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <figure className="min-w-0">
              <div className="grid aspect-[4/5] place-items-center overflow-hidden rounded-xl border border-border bg-muted/30">
                <CdnImage
                  alt={copy.ui.before}
                  className="h-full w-full object-cover"
                  src={page.source}
                />
              </div>
              <figcaption className="mt-2 text-xs text-muted-foreground">
                01 / {copy.ui.before}
              </figcaption>
            </figure>
            <figure className="min-w-0">
              <div className="grid aspect-[4/5] place-items-center overflow-hidden rounded-xl border border-border bg-muted/30">
                <CdnImage
                  alt={content.imageAlt}
                  className="h-full w-full object-contain"
                  src={page.result}
                />
              </div>
              <figcaption className="mt-2 text-xs text-muted-foreground">
                02 / {copy.ui.after}
              </figcaption>
            </figure>
          </div>
        </section>
        <div className="mx-auto w-full max-w-[88rem] px-4 pb-20 md:px-6">
          <DesignToolWorkbench key={page.kind} locale={locale} page={page} />
        </div>
        <section className="mx-auto w-full max-w-[88rem] px-4 pb-16 md:px-6">
          <div className="border-t border-border pt-10">
            <h2 className="text-2xl font-semibold">{copy.ui.nextTitle}</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              <a
                className="inline-flex min-h-11 items-center rounded-xl border border-border bg-card px-5 text-sm font-medium hover:bg-muted"
                href={getLocalizedPath("/ai-dreamcore-generator", locale)}
                onClick={() => track("marketing_tool_ai_click", "dreamcore")}
              >
                {copy.ui.aiLink}
              </a>
              <a
                className="inline-flex min-h-11 items-center rounded-xl border border-border bg-card px-5 text-sm font-medium hover:bg-muted"
                href={getLocalizedPath("/pricing?tab=subscription", locale)}
                onClick={() => track("marketing_tool_pricing_click", "subscription")}
              >
                {copy.ui.pricingLink}
              </a>
            </div>
          </div>
        </section>
        <DesignStyleGallery locale={locale} source="local_tool" currentRoute={page.route} />
      </main>
      <PublicFooter />
    </div>
  );
}
