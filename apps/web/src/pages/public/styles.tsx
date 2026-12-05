import { ArrowUpRight } from "@phosphor-icons/react";
import { type MetaFunction, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { styleCollection, styleCollectionCopy } from "../../../marketing/data/style-collection";
import { getToolCategory } from "../../../marketing/data/tool-categories";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = styleCollectionCopy[getPublicLocale(args.location.pathname)];
  return createPublicPageMeta({
    canonicalPath: "/styles",
    title: copy.seoTitle,
    description: copy.description,
    imagePath: "/style-collection/anime-after.webp",
  })(args);
};

export default function StylesPage() {
  const locale = getPublicLocale(useLocation().pathname);
  const copy = styleCollectionCopy[locale];
  const styles = styleCollection.filter((style) => getToolCategory(style.route) === "style");
  const faqJsonLd = createFaqJsonLd(copy.faqs);
  return (
    <div className="min-h-screen text-foreground">
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static localized schema, no user input
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqJsonLd).replaceAll("<", "\\u003c"),
        }}
      />
      <PublicHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-10"
      >
        <header className="py-8 md:py-14">
          <a
            className="mb-5 inline-flex text-sm text-muted-foreground underline underline-offset-4"
            href={getLocalizedPath("/tools", locale)}
          >
            {copy.allTools}
          </a>
          <p className="font-medium text-muted-foreground text-xs tracking-[0.16em]">
            {copy.eyebrow}
          </p>
          <h1 className="mt-4 text-balance font-serif text-4xl leading-tight tracking-tight md:text-6xl">
            {copy.title}
          </h1>
          <p className="mt-4 max-w-2xl text-pretty text-muted-foreground text-sm leading-6 md:text-base">
            {copy.lead}
          </p>
        </header>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-border border-t pt-4 text-muted-foreground text-xs">
          <span>
            {styles.length} {copy.count}
          </span>
          <span>{copy.note}</span>
        </div>
        <section
          aria-label={copy.eyebrow}
          className="grid gap-x-8 gap-y-9 md:grid-cols-2 md:gap-y-12"
        >
          {styles.map((style, index) => {
            const [title, description] = style.copy[locale];
            return (
              <article key={style.id}>
                <a
                  href={getLocalizedPath(style.route, locale)}
                  className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-4"
                >
                  <div className="grid aspect-4/3 grid-cols-2 gap-px overflow-hidden rounded-xl bg-border">
                    {(["before", "after"] as const).map((side) => (
                      <div className="relative min-w-0 overflow-hidden bg-muted" key={side}>
                        <CdnImage
                          src={side === "before" ? style.beforeSrc : style.afterSrc}
                          alt={`${title} — ${copy[side]}`}
                          loading={index < 2 ? "eager" : "lazy"}
                          decoding="async"
                          className={`absolute inset-0 h-full w-full ${"kind" in style || "requiresPhoto" in style ? "object-contain" : "object-cover"}`}
                          style={{ objectPosition: style.position }}
                          width={600}
                          height={800}
                        />
                        <span className="absolute bottom-3 left-3 rounded-full bg-background/95 px-2.5 py-1 text-[11px] font-medium text-foreground">
                          {copy[side]}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <h2 className="font-medium text-xl tracking-tight md:text-2xl">{title}</h2>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium md:text-sm">
                      {copy.action}
                      <ArrowUpRight
                        aria-hidden
                        size={16}
                        className="motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
                      />
                    </span>
                  </div>
                  <p className="mt-2 text-muted-foreground text-sm leading-6">{description}</p>
                </a>
                {"sourceUrl" in style ? (
                  <p className="mt-2 text-muted-foreground text-[11px]">
                    {copy.photo}:{" "}
                    <a
                      className="underline decoration-border underline-offset-2 hover:text-foreground"
                      href={style.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {style.photographer} / Unsplash
                    </a>
                  </p>
                ) : null}
              </article>
            );
          })}
        </section>
        <section
          aria-labelledby="style-collection-faq-title"
          className="mt-16 scroll-mt-24 border-border border-t pt-10"
          id="style-collection-faq"
        >
          <h2
            className="font-serif text-3xl tracking-tight md:text-4xl"
            id="style-collection-faq-title"
          >
            {copy.faqTitle}
          </h2>
          <div className="mt-6 divide-y divide-border border-border border-t">
            {copy.faqs.map((faq) => (
              <div className="py-4" key={faq.question}>
                <h3 className="font-medium text-sm">{faq.question}</h3>
                <p className="mt-2 max-w-3xl text-muted-foreground text-sm leading-6">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
