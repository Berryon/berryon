import { ArrowUpRight } from "@phosphor-icons/react";
import { type MetaFunction, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { getLocalizedPublicPath, getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import {
  getImageToImageCopy,
  IMAGE_TO_IMAGE_LOCALES,
  IMAGE_TO_IMAGE_ROUTE,
} from "../../../marketing/data/image-to-image";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const locale = getPublicLocale(args.location.pathname);
  const copy = getImageToImageCopy(locale);
  return createPublicPageMeta({
    availableLocales: IMAGE_TO_IMAGE_LOCALES,
    canonicalPath: IMAGE_TO_IMAGE_ROUTE,
    description: copy.seoDescription,
    imagePath: "/seedream-5-5/hero-desk.webp",
    title: copy.seoTitle,
  })(args);
};

export default function ImageToImagePage() {
  const locale = getPublicLocale(useLocation().pathname);
  const copy = getImageToImageCopy(locale);
  const faqJsonLd = createFaqJsonLd(copy.faqs);
  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: copy.title,
    description: copy.seoDescription,
    url: `${SITE_BASE_URL}${getLocalizedPublicPath(IMAGE_TO_IMAGE_ROUTE, locale)}`,
    hasPart: copy.groups.flatMap((group) =>
      group.items.map((item) => ({
        "@type": "WebPage",
        name: item.label,
        description: item.body,
        url: `${SITE_BASE_URL}${getLocalizedPublicPath(item.href, locale)}`,
      })),
    ),
  };

  return (
    <div className="min-h-screen text-foreground">
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static localized schema, no user input
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqJsonLd).replaceAll("<", "\\u003c"),
        }}
      />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static localized schema, no user input
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(collectionJsonLd).replaceAll("<", "\\u003c"),
        }}
      />
      <PublicHeader />
      <main
        className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-10"
        data-testid="image-to-image-hub"
        id="main-content"
        tabIndex={-1}
      >
        <header className="py-8 md:py-14">
          <a
            className="mb-5 inline-flex text-muted-foreground text-sm underline underline-offset-4"
            href={getLocalizedPublicPath("/tools", locale)}
          >
            {copy.allToolsLabel}
          </a>
          <p className="font-medium text-muted-foreground text-xs tracking-[0.16em]">
            {copy.eyebrow}
          </p>
          <h1 className="mt-4 max-w-4xl text-balance font-serif text-4xl leading-tight tracking-tight md:text-6xl">
            {copy.title}
          </h1>
          <p className="mt-4 max-w-3xl text-pretty text-base text-muted-foreground leading-7 md:text-lg">
            {copy.lead}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild className="h-11 rounded-full px-6">
              <a href="/app">{copy.primaryCta}</a>
            </Button>
            <Button asChild className="h-11 rounded-full px-6" variant="secondary">
              <a href={getLocalizedPublicPath("/tools", locale)}>{copy.secondaryCta}</a>
            </Button>
          </div>
          <nav
            aria-label={copy.eyebrow}
            className="mt-8 flex flex-wrap gap-2 border-border border-t pt-5"
          >
            {copy.groups.map((group) => (
              <a
                className="rounded-full border border-border px-3.5 py-1.5 text-muted-foreground text-xs transition-colors hover:border-foreground hover:text-foreground"
                href={`#${group.id}`}
                key={group.id}
              >
                {group.eyebrow}
              </a>
            ))}
          </nav>
        </header>

        <div className="space-y-16">
          {copy.groups.map((group) => (
            <section
              aria-labelledby={`${group.id}-title`}
              className="scroll-mt-24 border-border border-t pt-10"
              id={group.id}
              key={group.id}
            >
              <p className="font-medium text-muted-foreground text-xs tracking-[0.16em]">
                {group.eyebrow}
              </p>
              <h2
                className="mt-2 font-serif text-3xl tracking-tight md:text-4xl"
                id={`${group.id}-title`}
              >
                {group.title}
              </h2>
              <p className="mt-2 max-w-2xl text-muted-foreground text-sm leading-6 md:text-base">
                {group.body}
              </p>
              <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {group.items.map((item) => (
                  <article key={item.href}>
                    <a
                      className="group flex h-full flex-col rounded-2xl border border-border bg-background p-5 transition-colors hover:bg-muted/35"
                      href={getLocalizedPublicPath(item.href, locale)}
                    >
                      {item.beforeSrc && item.afterSrc ? (
                        <div className="mb-4 grid aspect-4/3 grid-cols-2 gap-px overflow-hidden rounded-xl bg-border">
                          {(
                            [
                              ["before", item.beforeSrc, copy.beforeLabel],
                              ["after", item.afterSrc, copy.afterLabel],
                            ] as const
                          ).map(([side, src, label]) => (
                            <div className="relative min-w-0 overflow-hidden bg-muted" key={side}>
                              <CdnImage
                                alt={`${item.label} — ${label}`}
                                className="h-full w-full object-cover"
                                decoding="async"
                                height={480}
                                loading="lazy"
                                src={src}
                                width={360}
                              />
                              <span className="absolute bottom-2 left-2 rounded-full bg-background/90 px-2 py-0.5 font-medium text-[10px] text-foreground">
                                {label}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : item.afterSrc ? (
                        <div className="mb-4 aspect-4/3 overflow-hidden rounded-xl border border-border bg-muted">
                          <CdnImage
                            alt={item.label}
                            className="h-full w-full object-cover"
                            decoding="async"
                            height={480}
                            loading="lazy"
                            src={item.afterSrc}
                            width={640}
                          />
                        </div>
                      ) : null}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-medium text-lg tracking-tight">{item.label}</h3>
                          {item.badge ? (
                            <span className="rounded-full bg-primary px-2 py-0.5 font-medium text-[10px] text-primary-foreground">
                              {item.badge}
                            </span>
                          ) : null}
                        </div>
                        <ArrowUpRight
                          aria-hidden
                          className="mt-1 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                          size={16}
                        />
                      </div>
                      <p className="mt-2 flex-1 text-muted-foreground text-sm leading-6">
                        {item.body}
                      </p>
                      <span className="mt-4 inline-flex items-center gap-1 font-medium text-xs underline underline-offset-4">
                        {copy.openToolLabel}
                      </span>
                    </a>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>

        <section
          aria-labelledby="image-to-image-models-title"
          className="mt-16 border-border border-t pt-10"
          id="models"
        >
          <h2
            className="font-serif text-3xl tracking-tight md:text-4xl"
            id="image-to-image-models-title"
          >
            {copy.modelTableTitle}
          </h2>
          <p className="mt-2 max-w-2xl text-muted-foreground text-sm leading-6 md:text-base">
            {copy.modelTableLead}
          </p>
          <div className="mt-6 overflow-x-auto rounded-2xl border border-border">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-border border-b bg-muted/40">
                <tr>
                  {copy.modelTableHeaders.map((header) => (
                    <th className="px-4 py-3 font-medium text-foreground" key={header} scope="col">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {copy.modelTableRows.map((row) => (
                  <tr key={row.model}>
                    <td className="px-4 py-3.5 align-top font-medium">
                      <a
                        className="underline underline-offset-4 hover:text-primary"
                        href={getLocalizedPublicPath(row.href, locale)}
                      >
                        {row.model}
                      </a>
                    </td>
                    <td className="px-4 py-3.5 align-top text-muted-foreground leading-6">
                      {row.bestFor}
                    </td>
                    <td className="px-4 py-3.5 align-top text-muted-foreground leading-6">
                      {row.references}
                    </td>
                    <td className="px-4 py-3.5 align-top text-muted-foreground leading-6">
                      {row.tradeoff}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section
          aria-labelledby="image-to-image-faq-title"
          className="mt-16 scroll-mt-24 border-border border-t pt-10"
          id="faq"
        >
          <h2
            className="font-serif text-3xl tracking-tight md:text-4xl"
            id="image-to-image-faq-title"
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
