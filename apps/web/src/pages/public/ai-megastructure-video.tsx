import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import {
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { ROUTES } from "@/lib/routes";
import {
  aiMegastructureVideoAssets,
  aiMegastructureVideoGallery,
  aiMegastructureVideoHeroClips,
  aiMegastructureVideoOg,
} from "../../../marketing/data/ai-megastructure-video-assets";
import {
  aiMegastructureVideoPageLocales,
  getAiMegastructureVideoCopy,
} from "../../../marketing/data/locales/ai-megastructure-video";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const copy = getAiMegastructureVideoCopy(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    availableLocales: aiMegastructureVideoPageLocales,
    canonicalPath: "/ai-megastructure-video",
    description: copy.description,
    imagePath: aiMegastructureVideoOg.src,
    title: copy.title,
  })(args);
};

export default function AiMegastructureVideoPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = getAiMegastructureVideoCopy(locale);
  const canonical = getLocalizedCanonical("/ai-megastructure-video", pathname);
  const faqJsonLd = createFaqJsonLd(copy.faqs.map(([question, answer]) => ({ question, answer })));
  const appJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: copy.h1,
    description: copy.description,
    url: canonical,
    applicationCategory: "DesignApplication",
    operatingSystem: "Web",
    potentialAction: {
      "@type": "CreateAction",
      target: { "@type": "EntryPoint", urlTemplate: `${canonical}#gallery` },
    },
  };
  const publishedClips = aiMegastructureVideoHeroClips.filter((clip) => clip.src);

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-[80rem] px-5 pt-6 pb-12 md:px-8 md:pt-8"
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(appJsonLd).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />

        <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-[0.16em] text-muted-foreground">
              {copy.eyebrow}
            </p>
            <h1 className="mt-3 max-w-4xl font-serif text-4xl font-semibold leading-[1.02] tracking-[-0.04em] md:text-5xl">
              {copy.h1}
            </h1>
            <p className="mt-3 max-w-2xl text-muted-foreground">{copy.lede}</p>
            <p className="mt-2 text-sm text-muted-foreground">{copy.facts}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <a
              className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
              href={ROUTES.HOME}
            >
              {copy.primaryCta}
            </a>
            <a
              className="inline-flex h-11 items-center justify-center rounded-full border border-border px-5 text-sm"
              href={getLocalizedPublicPath("/seedance-2-5", locale)}
            >
              {copy.secondaryCta}
            </a>
          </div>
        </section>

        <section className="mt-8" data-testid="ai-megastructure-video-hero" id="gallery">
          {publishedClips.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {publishedClips.map((clip) => {
                const poster = aiMegastructureVideoAssets[clip.posterId];
                return (
                  <div
                    className="overflow-hidden rounded-2xl border border-border bg-muted/20"
                    key={clip.id}
                  >
                    <video
                      className="aspect-video w-full object-cover"
                      controls
                      playsInline
                      poster={poster.src}
                      preload="metadata"
                      src={clip.src ?? undefined}
                    >
                      <track kind="captions" />
                    </video>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border bg-muted/20">
              <CdnImage
                alt={copy.captions[aiMegastructureVideoOg.id]}
                className="aspect-video w-full object-cover"
                height={aiMegastructureVideoOg.height}
                src={aiMegastructureVideoOg.src}
                width={aiMegastructureVideoOg.width}
              />
            </div>
          )}
          {publishedClips.length === 0 ? (
            <p
              className="mt-3 text-sm text-muted-foreground"
              data-testid="ai-megastructure-video-deferred"
            >
              {copy.deferredVideo}
            </p>
          ) : null}
        </section>

        <section className="mt-12" data-testid="ai-megastructure-video-gallery">
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <h2 className="font-serif text-3xl md:text-4xl">{copy.galleryTitle}</h2>
            <p className="text-sm text-muted-foreground">{copy.galleryNote}</p>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {aiMegastructureVideoGallery.map((asset) => (
              <figure className="overflow-hidden rounded-xl border border-border" key={asset.id}>
                <CdnImage
                  alt={copy.captions[asset.id] ?? asset.id}
                  className="aspect-[4/3] w-full object-cover"
                  height={asset.height}
                  src={asset.src}
                  width={asset.width}
                />
                <figcaption className="px-3 py-2 text-sm text-muted-foreground">
                  {copy.captions[asset.id] ?? asset.id}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="mt-12" data-testid="ai-megastructure-video-comparison">
          {copy.tables.map((table) => (
            <div className="mt-10 border-t border-border pt-10 first:mt-0" key={table.title}>
              <h2 className="font-serif text-3xl md:text-4xl">{table.title}</h2>
              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[34rem] text-left text-sm">
                  <caption className="sr-only">{table.title}</caption>
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      {table.headers.map((header) => (
                        <th className="py-3 pr-5 font-medium" key={header} scope="col">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row) => (
                      <tr className="border-b border-border align-top" key={row[0]}>
                        {row.map((cell, index) => (
                          <td
                            className={
                              index === 0
                                ? "py-3 pr-5 font-medium"
                                : "py-3 pr-5 text-muted-foreground"
                            }
                            key={cell}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </section>

        <section className="mt-12 grid gap-6 border-t border-border pt-10 md:grid-cols-2">
          <article>
            <h2 className="font-serif text-2xl">{copy.videoTitle}</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{copy.videoBody}</p>
          </article>
          <article>
            <h2 className="font-serif text-2xl">{copy.stillTitle}</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{copy.stillBody}</p>
          </article>
        </section>

        <p
          className="mt-6 text-sm leading-6 text-muted-foreground"
          data-testid="ai-megastructure-video-credits"
        >
          {copy.creditsNote}
        </p>

        <section className="mt-12 border-t border-border pt-10">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.stepsTitle}</h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {copy.steps.map((step, index) => (
              <li key={step.title}>
                <p className="font-serif text-3xl text-muted-foreground">{index + 1}</p>
                <h3 className="mt-2 font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <div className="mt-8 flex flex-wrap gap-3 text-sm">
          <a className="rounded-full border border-border px-4 py-2" href={ROUTES.HOME}>
            {copy.canvasCta}
          </a>
          <a
            className="rounded-full border border-border px-4 py-2"
            href={getLocalizedPublicPath("/pricing?tab=subscription", locale)}
          >
            {copy.plansCta}
          </a>
          <a
            className="rounded-full border border-border px-4 py-2"
            href={getLocalizedPublicPath("/megastructure", locale)}
          >
            /megastructure
          </a>
          <a
            className="rounded-full border border-border px-4 py-2"
            href={getLocalizedPublicPath("/kling-3-0", locale)}
          >
            Kling 3.0
          </a>
        </div>

        <section className="mt-16 border-t border-border pt-10" id="faq">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.faqTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {copy.faqs.map(([question, answer]) => (
              <article key={question}>
                <h3 className="font-semibold">{question}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="mt-16 border-t border-border pt-8"
          data-testid="ai-megastructure-video-related"
        >
          <h2 className="font-serif text-2xl">{copy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {copy.related.map(([label, href]) => (
              <a href={getLocalizedPublicPath(href, locale)} key={href}>
                {label}
              </a>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
