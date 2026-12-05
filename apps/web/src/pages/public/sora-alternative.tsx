import type { VideoAspectRatio, VideoResolution } from "@repo/shared";
import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { getLocalizedCanonical, getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingVideoGenerator } from "../../../marketing/components/marketing/MarketingVideoGenerator";
import {
  getSoraAlternativeCopy,
  soraAlternativePageLocales,
} from "../../../marketing/data/locales/sora-alternative";
import {
  getSoraAlternativeModelFacts,
  soraAlternativeBrandStudies,
  soraAlternativeGenerator,
  soraAlternativeGeneratorModelIds,
  soraAlternativePrompt,
  soraAlternativeRoute,
  soraAlternativeSamePrompt,
  soraAlternativeSources,
} from "../../../marketing/data/sora-alternative";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { buildLaunchIntentUrl } from "../../../marketing/lib/launch-intent";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createBreadcrumbJsonLd } from "../../../marketing/lib/page-meta";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const copy = getSoraAlternativeCopy(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    availableLocales: soraAlternativePageLocales,
    canonicalPath: soraAlternativeRoute,
    description: copy.description,
    imagePath: soraAlternativeSamePrompt.clips[1].poster,
    title: copy.title,
  })(args);
};

function videosIn(button: HTMLButtonElement) {
  return [...(button.closest("section")?.querySelectorAll("video") ?? [])];
}

export default function SoraAlternativePage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = getSoraAlternativeCopy(locale);
  const canonical = getLocalizedCanonical(soraAlternativeRoute, pathname);
  const models = getSoraAlternativeModelFacts();
  const canvasHref = buildLaunchIntentUrl({
    modelId: soraAlternativeGenerator.modelId,
    prompt: soraAlternativePrompt,
    params: {
      aspectRatio: soraAlternativeGenerator.aspectRatio,
      duration: soraAlternativeGenerator.duration,
      resolution: soraAlternativeGenerator.resolution,
    },
  });
  const schema = [
    createBreadcrumbJsonLd([{ name: copy.h1, path: soraAlternativeRoute }], locale),
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: copy.h1,
      description: copy.description,
      url: canonical,
      citation: soraAlternativeSources.map((source, index) => ({
        "@type": "CreativeWork",
        name: copy.sources[index],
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
        data-testid="sora-alternative"
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />
        <section className="max-w-3xl">
          <p className="font-bold text-muted-foreground text-xs tracking-[0.16em]">
            {copy.eyebrow}
          </p>
          <h1 className="mt-3 font-serif text-4xl leading-[1.05] tracking-tight md:text-5xl">
            {copy.h1}
          </h1>
          <p className="mt-3 text-muted-foreground text-sm">{copy.facts}</p>
          <p className="mt-5 text-muted-foreground leading-7">{copy.lede}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              className="inline-flex h-11 items-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
              href="#model-generator"
            >
              {copy.generateCta}
            </a>
            <a
              className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm"
              href={canvasHref}
            >
              {copy.canvasCta}
            </a>
            <a
              className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm"
              href={getLocalizedPath("/pricing?tab=credits", locale)}
            >
              {copy.creditsCta}
            </a>
          </div>
        </section>

        <section className="mt-10 border-border border-t pt-8" data-testid="sora-same-prompt">
          <h2 className="font-serif text-3xl">{copy.comparisonTitle}</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
            {copy.comparisonIntro}
          </p>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {soraAlternativeSamePrompt.clips.map((clip) => (
              <DemoVideo
                alt={`${copy.modelName[clip.modelId]} — ${copy.comparisonTitle}`}
                caption={copy.modelName[clip.modelId]}
                key={clip.modelId}
                mark={copy.pageMark}
                meta={`${soraAlternativeSamePrompt.duration}s · ${soraAlternativeSamePrompt.resolution} · ${soraAlternativeSamePrompt.aspectRatio}`}
                poster={clip.poster}
                src={clip.src}
              />
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              className="rounded-full border border-border px-4 py-2 text-sm"
              onClick={(event) => {
                const videos = videosIn(event.currentTarget);
                for (const video of videos) {
                  video.pause();
                  video.currentTime = 0;
                }
                void Promise.all(videos.map((video) => video.play())).catch(() => {
                  for (const video of videos) video.pause();
                });
              }}
              type="button"
            >
              {copy.play}
            </button>
            <button
              className="rounded-full border border-border px-4 py-2 text-sm"
              onClick={(event) => {
                for (const video of videosIn(event.currentTarget)) video.pause();
              }}
              type="button"
            >
              {copy.pause}
            </button>
          </div>
          <p className="mt-4 max-w-3xl text-muted-foreground text-sm leading-6">
            {copy.comparisonNote}
          </p>
          <details className="mt-4 rounded-xl bg-muted/40 px-4 py-3">
            <summary className="cursor-pointer font-medium text-sm">{copy.promptLabel}</summary>
            <p className="mt-3 text-muted-foreground text-sm leading-7" lang="en">
              {soraAlternativePrompt}
            </p>
          </details>
        </section>

        <section className="mt-12 border-border border-t pt-8" data-testid="sora-brand-studies">
          <h2 className="font-serif text-3xl">{copy.brandTitle}</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
            {copy.brandIntro}
          </p>
          <div className="mt-6 grid gap-5 lg:grid-cols-3">
            {soraAlternativeBrandStudies.map((study) => {
              const brand = copy.brand[study.id];
              const meta = [study.duration ? `${study.duration}s` : null, study.resolution]
                .filter(Boolean)
                .join(" · ");
              return (
                <DemoVideo
                  alt={brand.alt}
                  caption={brand.title}
                  key={study.id}
                  mark={copy.pageMark}
                  meta={meta}
                  note={brand.caption}
                  poster={study.poster}
                  src={study.src}
                />
              );
            })}
          </div>
        </section>

        <MarketingVideoGenerator
          className="mt-12 scroll-mt-28"
          initialAspectRatio={soraAlternativeGenerator.aspectRatio as VideoAspectRatio}
          initialDuration={soraAlternativeGenerator.duration}
          initialPrompt={soraAlternativePrompt}
          initialResolution={soraAlternativeGenerator.resolution as VideoResolution}
          locale={locale}
          modelIds={soraAlternativeGeneratorModelIds}
          slug="sora-alternative"
          title={copy.generatorTitle}
        />
        <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
          {copy.generatorNote}
        </p>

        <section className="mt-12 border-border border-t pt-8">
          <h2 className="font-serif text-3xl">{copy.tableTitle}</h2>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <thead>
                <tr>
                  {copy.tableHead.map((heading) => (
                    <th
                      className="border-border border-b py-3 pr-4 font-medium"
                      key={heading}
                      scope="col"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {models.map((model) => (
                  <tr key={model.modelId}>
                    <th
                      className="border-border border-b py-4 pr-4 align-top font-medium"
                      scope="row"
                    >
                      <a
                        className="underline underline-offset-4"
                        href={getLocalizedPath(model.page, locale)}
                      >
                        {copy.modelName[model.modelId]}
                      </a>
                      <p className="mt-1 font-mono font-normal text-muted-foreground text-xs">
                        {model.modelId}
                      </p>
                    </th>
                    <td className="border-border border-b py-4 pr-4 align-top text-muted-foreground">
                      {copy.duration[model.modelId]}
                    </td>
                    <td className="border-border border-b py-4 pr-4 align-top text-muted-foreground">
                      {copy.audio[model.audio]}
                    </td>
                    <td className="border-border border-b py-4 pr-4 align-top text-muted-foreground">
                      {copy.realism[model.modelId]}
                    </td>
                    <td className="border-border border-b py-4 pr-4 align-top text-muted-foreground">
                      {model.plan === "starter" ? copy.planStarter : copy.planAny}
                    </td>
                    <td className="border-border border-b py-4 pr-4 align-top">
                      <p className="font-medium">{model.credits}</p>
                      <p className="mt-1 text-muted-foreground text-xs">
                        {copy.quoteSetting[model.modelId]}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-3xl text-muted-foreground text-xs leading-6">{copy.tableNote}</p>
          <p className="mt-2 max-w-3xl text-muted-foreground text-xs leading-6">{copy.alsoLive}</p>
        </section>

        <section className="mt-12 border-border border-t pt-8" id="faq">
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

        <section className="mt-12 border-border border-t pt-8" data-testid="related-models">
          <h2 className="font-serif text-2xl">{copy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {copy.related.map(([label, href]) => (
              <a href={getLocalizedPath(href, locale)} key={href}>
                {label}
              </a>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="font-serif text-2xl">{copy.sourcesTitle}</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {soraAlternativeSources.map((source, index) => (
              <li key={source.href}>
                <a
                  className="underline underline-offset-4"
                  href={source.href}
                  rel="noreferrer"
                  target="_blank"
                >
                  {copy.sources[index]}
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

function DemoVideo({
  alt,
  caption,
  mark,
  meta,
  note,
  poster,
  src,
}: {
  alt: string;
  caption: string;
  mark: string;
  meta: string;
  note?: string;
  poster?: string;
  src: string;
}) {
  return (
    <figure className="min-w-0">
      <div className="relative">
        <video
          aria-label={alt}
          className="aspect-video w-full rounded-xl bg-muted object-contain"
          controls
          muted
          playsInline
          poster={poster ? marketingAssetUrl(poster) : undefined}
          preload={poster ? "none" : "metadata"}
          src={marketingAssetUrl(src)}
        />
        <p className="pointer-events-none absolute top-3 left-3 rounded-full bg-background/90 px-3 py-1 font-semibold text-xs">
          {mark}
        </p>
      </div>
      <figcaption className="mt-3 text-muted-foreground text-sm leading-6">
        <p className="font-medium text-foreground">{caption}</p>
        {meta ? <p className="mt-1">{meta}</p> : null}
        {note ? <p className="mt-1">{note}</p> : null}
      </figcaption>
    </figure>
  );
}
