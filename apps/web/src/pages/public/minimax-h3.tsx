import type { VideoAspectRatio, VideoResolution } from "@repo/shared";
import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import {
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingVideoGenerator } from "../../../marketing/components/marketing/MarketingVideoGenerator";
import { getMinimaxH3Copy } from "../../../marketing/data/locales/minimax-h3";
import {
  minimaxH3BrandRun,
  minimaxH3CanvasModelId,
  minimaxH3Proof,
  minimaxH3Route,
  minimaxH3Sources,
} from "../../../marketing/data/minimax-h3";
import { buildLaunchIntentUrl } from "../../../marketing/lib/launch-intent";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createBreadcrumbJsonLd } from "../../../marketing/lib/page-meta";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const pageCopy = getMinimaxH3Copy(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    canonicalPath: minimaxH3Route,
    description: pageCopy.description,
    title: pageCopy.title,
  })(args);
};

export default function MinimaxH3Page() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const pageCopy = getMinimaxH3Copy(locale);
  const canonical = getLocalizedCanonical(minimaxH3Route, pathname);
  const plansHref = getLocalizedPublicPath("/pricing?tab=subscription", locale);
  const canvasHref = buildLaunchIntentUrl({
    modelId: minimaxH3CanvasModelId,
    prompt: pageCopy.brandPrompt,
    params: {
      aspectRatio: minimaxH3BrandRun.aspectRatio,
      duration: minimaxH3BrandRun.duration,
      resolution: minimaxH3BrandRun.resolution,
    },
  });
  const schema = [
    createBreadcrumbJsonLd([{ name: "MiniMax H3", path: minimaxH3Route }], locale),
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: pageCopy.h1,
      description: pageCopy.description,
      url: canonical,
      citation: minimaxH3Sources.map((source, index) => ({
        "@type": "CreativeWork",
        name: pageCopy.sources[index],
        url: source.href,
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: pageCopy.faqs.map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-352 px-4 pt-8 pb-16 md:px-6"
        data-testid="minimax-h3"
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />
        <section className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
          <figure className="min-w-0 lg:col-start-2">
            <video
              aria-label={pageCopy.proofAlt}
              className="aspect-video w-full rounded-xl bg-muted object-contain"
              controls
              muted
              playsInline
              preload="metadata"
              src={marketingAssetUrl(minimaxH3Proof.src)}
            />
            <figcaption className="mt-3 text-muted-foreground text-sm leading-6">
              <p>{pageCopy.proofCaption}</p>
              <p className="mt-1">
                {minimaxH3Proof.duration}s · {minimaxH3Proof.resolution} · {minimaxH3Proof.modelId}{" "}
                · {pageCopy.proofNote} · {pageCopy.proofGap}
              </p>
            </figcaption>
          </figure>
          <div className="lg:col-start-1 lg:row-start-1">
            <p className="font-bold text-muted-foreground text-xs tracking-[0.16em]">
              {pageCopy.eyebrow}
            </p>
            <h1 className="mt-3 font-serif text-4xl leading-[1.05] tracking-tight md:text-5xl">
              {pageCopy.h1}
            </h1>
            <p className="mt-3 text-muted-foreground text-sm">{pageCopy.facts}</p>
            <p className="mt-5 max-w-xl text-muted-foreground leading-7">{pageCopy.lede}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                className="inline-flex h-11 items-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
                href={canvasHref}
              >
                {pageCopy.canvasCta}
              </a>
              <a
                className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm"
                href="#model-generator"
              >
                {pageCopy.onPageCta}
              </a>
              <a
                className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm"
                href={plansHref}
              >
                {pageCopy.plansCta}
              </a>
            </div>
          </div>
        </section>

        <MarketingVideoGenerator
          className="mt-16 scroll-mt-28"
          initialAspectRatio={minimaxH3BrandRun.aspectRatio as VideoAspectRatio}
          initialDuration={minimaxH3BrandRun.duration}
          initialPrompt={pageCopy.brandPrompt}
          initialResolution={minimaxH3BrandRun.resolution as VideoResolution}
          locale={locale}
          modelIds={[minimaxH3CanvasModelId]}
          slug="minimax-h3"
          title={pageCopy.generatorTitle}
        />
        <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
          {pageCopy.generatorNote}
        </p>

        <section className="mt-16 border-border border-t pt-10">
          <h2 className="font-serif text-3xl">{pageCopy.modelsTitle}</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
            {pageCopy.modelsIntro}
          </p>
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            {pageCopy.models.map((model) => (
              <article className="rounded-2xl border border-border p-5" key={model.id}>
                <p className="font-mono text-muted-foreground text-xs">{model.id}</p>
                <h3 className="mt-3 font-serif text-2xl">{model.name}</h3>
                <p className="mt-2 text-sm">{model.role}</p>
                <ul className="mt-4 space-y-2 text-muted-foreground text-sm leading-6">
                  {model.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16 border-border border-t pt-10">
          <h2 className="font-serif text-3xl">{pageCopy.limitsTitle}</h2>
          <ul className="mt-5 max-w-3xl space-y-3 text-muted-foreground text-sm leading-6">
            {pageCopy.limits.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="mt-16 border-border border-t pt-10">
          <h2 className="font-serif text-3xl">{pageCopy.availabilityTitle}</h2>
          <p className="mt-5 max-w-3xl text-muted-foreground text-sm leading-7">
            {pageCopy.availabilityBody}
          </p>
        </section>

        <section className="mt-16 border-border border-t pt-10" id="faq">
          <h2 className="font-serif text-3xl">{pageCopy.faqTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {pageCopy.faqs.map(([question, answer]) => (
              <article key={question}>
                <h3 className="font-semibold">{question}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16 border-border border-t pt-8" data-testid="related-models">
          <h2 className="font-serif text-2xl">{pageCopy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {pageCopy.related.map(([label, href]) => (
              <a href={getLocalizedPublicPath(href, locale)} key={href}>
                {label}
              </a>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="font-serif text-2xl">{pageCopy.sourcesTitle}</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {minimaxH3Sources.map((source, index) => (
              <li key={source.href}>
                <a
                  className="underline underline-offset-4"
                  href={source.href}
                  rel="noreferrer"
                  target="_blank"
                >
                  {pageCopy.sources[index]}
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
