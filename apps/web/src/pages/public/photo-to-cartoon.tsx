import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { StyleCollectionLink } from "@/components/public/style-collection-link";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { cartoonStylePages } from "../../../marketing/data/cartoon-style-pages";
import { hubCopy } from "../../../marketing/data/locales/cartoon-pages";
import { getLocalizedPath } from "../../../marketing/lib/i18n";

const canonicalPath = "/photo-to-cartoon";

// Thin style hub: keep the page and its locale copies reachable, but out of the index.
// Leaf route meta replaces root meta, so the noindex tag has to live on this module.
export const handle = { indexable: false, marketing: true };
export const meta: MetaFunction = (args) => {
  const copy = hubCopy[getPublicLocale(args.location.pathname)];
  return [
    { name: "robots", content: "noindex,nofollow" },
    ...(createPublicPageMeta({
      canonicalPath,
      description: copy.seoDescription,
      imagePath: cartoonStylePages[0].examples[0].afterSrc,
      includeAlternateLinks: false,
      title: copy.seoTitle,
    })(args) ?? []),
  ];
};

export default function PhotoToCartoonPage() {
  const locale = getPublicLocale(useLocation().pathname);
  const copy = hubCopy[locale];
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <StyleCollectionLink locale={locale} />
        <section className="mx-auto w-full max-w-352 px-4 py-14 md:px-6 md:py-20">
          <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
            {copy.eyebrow}
          </p>
          <div className="mt-5 grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
            <h1 className="max-w-4xl font-serif text-5xl leading-[0.9] tracking-[-0.055em] md:text-7xl">
              {copy.title}
            </h1>
            <div>
              <p className="max-w-2xl text-lg text-muted-foreground leading-8">{copy.body}</p>
              <p className="mt-4 text-sm">{copy.note}</p>
            </div>
          </div>
        </section>
        <section
          className="mx-auto grid w-full max-w-352 border-border border-y px-4 md:grid-cols-3 md:divide-x md:divide-border md:px-6"
          data-testid="cartoon-style-hub"
        >
          {cartoonStylePages.map((page) => {
            const pageCopy = page.copy[locale];
            return (
              <a
                className="group py-5 md:px-5"
                href={getLocalizedPath(page.route, locale)}
                key={page.slug}
              >
                <div
                  className="overflow-hidden rounded-lg bg-muted"
                  style={{ aspectRatio: "4 / 5" }}
                >
                  <CdnImage
                    alt={pageCopy.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                    loading="eager"
                    src={page.examples[0].afterSrc}
                  />
                </div>
                <p className="mt-5 font-serif text-3xl leading-none tracking-[-0.04em]">
                  {pageCopy.title}
                </p>
                <p className="mt-3 text-muted-foreground text-sm leading-6">
                  {pageCopy.runnerBody}
                </p>
                <span className="mt-5 inline-flex items-center font-medium text-sm">
                  {copy.cardCta}
                  <span
                    aria-hidden="true"
                    className="ml-2 transition-transform group-hover:translate-x-1"
                  >
                    →
                  </span>
                </span>
              </a>
            );
          })}
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
