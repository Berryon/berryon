import { type MetaFunction, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import {
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { BeforeAfterMaker } from "../../../marketing/components/marketing/BeforeAfterMaker";
import {
  beforeAfterAssets,
  beforeAfterCopy,
  beforeAfterRoute,
} from "../../../marketing/data/locales/before-after";

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = beforeAfterCopy[getPublicLocale(args.location.pathname)];
  return createPublicPageMeta({
    canonicalPath: beforeAfterRoute,
    title: copy.seoTitle,
    description: copy.description,
    imagePath: beforeAfterAssets.after,
  })(args);
};

export default function BeforeAfterImageMakerPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = beforeAfterCopy[locale];
  const schema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: copy.title,
    description: copy.description,
    url: getLocalizedCanonical(beforeAfterRoute, pathname),
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires a modern browser with JavaScript and Canvas support",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-4 md:px-6">
        <section className="grid items-center gap-10 py-14 md:py-20 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
          <div>
            <p className="text-xs font-medium tracking-widest text-muted-foreground">
              {copy.eyebrow}
            </p>
            <h1 className="mt-5 text-balance font-serif text-4xl leading-[1.1] sm:text-5xl md:text-6xl">
              {copy.title}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-muted-foreground">
              {copy.description}
            </p>
            <Button asChild className="mt-7 rounded-full px-6">
              <a href="#maker">{copy.start}</a>
            </Button>
          </div>
          <figure>
            <div className="grid grid-cols-2 gap-2 overflow-hidden rounded-xl border border-border bg-card p-2">
              {[
                { src: beforeAfterAssets.before, alt: copy.beforeAlt, label: copy.before },
                { src: beforeAfterAssets.after, alt: copy.afterAlt, label: copy.after },
              ].map((photo) => (
                <div key={photo.src}>
                  <CdnImage
                    src={photo.src}
                    alt={photo.alt}
                    width={1000}
                    height={1000}
                    className="aspect-square w-full object-cover"
                  />
                  <p className="py-3 text-center text-sm font-medium">{photo.label}</p>
                </div>
              ))}
            </div>
            <figcaption className="mt-4">
              <p className="text-sm font-medium">{copy.exampleTitle}</p>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{copy.exampleNote}</p>
            </figcaption>
          </figure>
        </section>
        <BeforeAfterMaker copy={copy} key={locale} />
        <section className="mx-auto max-w-3xl py-16 md:py-20">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.faqTitle}</h2>
          <div className="mt-6 divide-y divide-border border-y border-border">
            {copy.faqs.map((faq) => (
              <details key={faq.question} className="py-5">
                <summary className="cursor-pointer font-medium">{faq.question}</summary>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">{faq.answer}</p>
              </details>
            ))}
          </div>
          <h2 className="mt-12 text-lg font-medium">{copy.more}</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <a href={getLocalizedPublicPath("/image-tools", locale)}>{copy.allTools}</a>
            </Button>
            <Button asChild variant="outline">
              <a href={getLocalizedPublicPath("/ai-background-remover", locale)}>
                {copy.removeBackground}
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href="/app">{copy.openCanvas}</a>
            </Button>
          </div>
        </section>
      </main>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static localized schema, no user input
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />
      <PublicFooter />
    </div>
  );
}
