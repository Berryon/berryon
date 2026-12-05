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
import {
  grokImagineVideoBrandRun,
  grokImagineVideoCanvasModelId,
  grokImagineVideoProof,
  grokImagineVideoRoute,
  grokImagineVideoSources,
} from "../../../marketing/data/grok-imagine-video";
import { getGrokImagineVideoCopy } from "../../../marketing/data/locales/grok-imagine-video";
import { buildLaunchIntentUrl } from "../../../marketing/lib/launch-intent";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createBreadcrumbJsonLd } from "../../../marketing/lib/page-meta";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const copy = getGrokImagineVideoCopy(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    canonicalPath: grokImagineVideoRoute,
    description: copy.description,
    title: copy.title,
  })(args);
};

export default function GrokImagineVideoPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = getGrokImagineVideoCopy(locale);
  const canonical = getLocalizedCanonical(grokImagineVideoRoute, pathname);
  const plansHref = getLocalizedPublicPath("/pricing?tab=subscription", locale);
  const canvasHref = buildLaunchIntentUrl({
    modelId: grokImagineVideoCanvasModelId,
    prompt: copy.brandPrompt,
    params: {
      aspectRatio: grokImagineVideoBrandRun.aspectRatio,
      duration: grokImagineVideoBrandRun.duration,
      resolution: grokImagineVideoBrandRun.resolution,
    },
  });
  const schema = [
    createBreadcrumbJsonLd([{ name: "Grok Imagine Video", path: grokImagineVideoRoute }], locale),
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: copy.h1,
      description: copy.description,
      url: canonical,
      citation: grokImagineVideoSources.map((source) => ({
        "@type": "CreativeWork",
        name: source.title,
        url: source.href,
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: copy.faqs.map(([question, answer]) => ({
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
        data-testid="grok-imagine-video"
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />
        <section className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
          <figure className="min-w-0 lg:col-start-2">
            <video
              aria-label={copy.proofAlt}
              className="aspect-video w-full rounded-xl bg-muted object-contain"
              controls
              muted
              playsInline
              preload="metadata"
              src={marketingAssetUrl(grokImagineVideoProof.src)}
            />
            <figcaption className="mt-3 text-muted-foreground text-sm leading-6">
              <p>{copy.proofCaption}</p>
              <p className="mt-1">
                {grokImagineVideoProof.duration}s · {grokImagineVideoProof.resolution} ·{" "}
                {grokImagineVideoProof.modelId} · {copy.proofGap}
              </p>
            </figcaption>
          </figure>
          <div className="lg:col-start-1 lg:row-start-1">
            <p className="font-bold text-muted-foreground text-xs tracking-[0.16em]">
              {copy.eyebrow}
            </p>
            <h1 className="mt-3 font-serif text-4xl leading-[1.05] tracking-tight md:text-5xl">
              {copy.h1}
            </h1>
            <p className="mt-3 text-muted-foreground text-sm">{copy.facts}</p>
            <p className="mt-5 max-w-xl text-muted-foreground leading-7">{copy.lede}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                className="inline-flex h-11 items-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
                href={canvasHref}
              >
                {copy.canvasCta}
              </a>
              <a
                className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm"
                href="#model-generator"
              >
                {copy.onPageCta}
              </a>
              <a
                className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm"
                href={plansHref}
              >
                {copy.plansCta}
              </a>
            </div>
          </div>
        </section>

        <MarketingVideoGenerator
          className="mt-16 scroll-mt-28"
          initialAspectRatio={grokImagineVideoBrandRun.aspectRatio as VideoAspectRatio}
          initialDuration={grokImagineVideoBrandRun.duration}
          initialPrompt={copy.brandPrompt}
          initialResolution={grokImagineVideoBrandRun.resolution as VideoResolution}
          locale={locale}
          modelIds={[grokImagineVideoCanvasModelId]}
          slug="grok-imagine-video"
          title={copy.generatorTitle}
        />
        <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
          {copy.generatorNote}
        </p>

        <section className="mt-16 border-border border-t pt-10">
          <h2 className="font-serif text-3xl">{copy.modelsTitle}</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
            {copy.modelsIntro}
          </p>
          <div className="mt-8 grid gap-6 lg:grid-cols-3">
            {copy.models.map((model) => (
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
          <p className="mt-4 text-muted-foreground text-xs leading-5">{copy.pricesNote}</p>
        </section>

        <section className="mt-16 grid gap-10 border-border border-t pt-10 md:grid-cols-2">
          <div>
            <h2 className="font-serif text-3xl">{copy.sharedTitle}</h2>
            <ul className="mt-5 space-y-3 text-muted-foreground text-sm leading-6">
              {copy.shared.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="font-serif text-3xl">{copy.availabilityTitle}</h2>
            <p className="mt-5 text-muted-foreground text-sm leading-7">{copy.availabilityBody}</p>
          </div>
        </section>

        <section className="mt-16 border-border border-t pt-10">
          <h2 className="font-serif text-3xl">{copy.workflowTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {copy.workflow.map(([title, body]) => (
              <article key={title}>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16 border-border border-t pt-10" id="faq">
          <h2 className="font-serif text-3xl">{copy.faqTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {copy.faqs.map(([question, answer]) => (
              <article key={question}>
                <h3 className="font-semibold">{question}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16 border-border border-t pt-8" data-testid="related-models">
          <h2 className="font-serif text-2xl">{copy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {copy.related.map(([label, href]) => (
              <a href={getLocalizedPublicPath(href, locale)} key={href}>
                {label}
              </a>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="font-serif text-2xl">{copy.sourcesTitle}</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {copy.sources.map(([label, href]) => (
              <li key={href}>
                <a
                  className="underline underline-offset-4"
                  href={href}
                  rel="noreferrer"
                  target="_blank"
                >
                  {label}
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
