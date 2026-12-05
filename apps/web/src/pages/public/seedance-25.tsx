import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { getLocalizedCanonical, getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingVideoGenerator } from "../../../marketing/components/marketing/MarketingVideoGenerator";
import {
  getSeedance25Copy,
  seedance25PageLocales,
} from "../../../marketing/data/locales/seedance-2-5";
import { seedanceComparisons } from "../../../marketing/data/seedance-comparison";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = getSeedance25Copy(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    canonicalPath: "/seedance-2-5",
    title: copy.title,
    description: copy.description,
    availableLocales: seedance25PageLocales,
  })(args);
};
export default function Seedance25Page() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = getSeedance25Copy(locale);
  const canonical = getLocalizedCanonical("/seedance-2-5", pathname);
  const examples = seedanceComparisons.map((example) => {
    const video = example.videos.find((item) => item.model === "2.5");
    return {
      aspectRatio: example.aspectRatio as "16:9",
      duration: example.duration,
      id: example.id,
      modelId: "seedance-2.5" as const,
      preview: video
        ? { alt: copy.presetTitles[example.id], poster: video.poster, src: video.src }
        : undefined,
      prompt: example.prompt,
      resolution: example.resolution as "720p",
      title: copy.presetTitles[example.id],
    };
  });
  const preview = seedanceComparisons[0].videos.find((video) => video.model === "2.5");
  const evidence = copy.evidence.map((item, index) => ({
    ...item,
    prompt: seedanceComparisons[index].prompt,
    src: seedanceComparisons[index].videos.find((video) => video.model === "2.5")?.src,
    poster: seedanceComparisons[index].videos.find((video) => video.model === "2.5")?.poster,
  }));
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-352 px-4 pt-6 pb-12 md:px-6 md:pt-8"
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "SoftwareApplication",
              name: "Seedance 2.5",
              description: copy.description,
              url: canonical,
              applicationCategory: "DesignApplication",
              operatingSystem: "Web",
              potentialAction: {
                "@type": "CreateAction",
                target: { "@type": "EntryPoint", urlTemplate: `${canonical}#model-generator` },
              },
            }),
          }}
          type="application/ld+json"
        />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: copy.faqs.map(([question, answer]) => ({
                "@type": "Question",
                name: question,
                acceptedAnswer: { "@type": "Answer", text: answer },
              })),
            }),
          }}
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
            <p className="mt-2 text-sm text-muted-foreground">{copy.facts}</p>
          </div>
          <a
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
            href="#model-generator"
          >
            {copy.tryCta}
          </a>
        </section>
        <section className="mt-4" data-testid="seedance25-evidence">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-xs font-bold tracking-[0.16em] text-muted-foreground">
              {copy.evidenceLabel}
            </p>
            <h2 className="text-sm font-medium">{copy.evidenceTitle}</h2>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {evidence.map((item) => (
              <figure className="min-w-0" key={item.title}>
                {item.src && (
                  <video
                    aria-label={item.title}
                    className="aspect-video w-full rounded-xl bg-black object-cover"
                    controls
                    muted
                    playsInline
                    poster={item.poster}
                    preload="metadata"
                    src={item.src}
                  />
                )}
                <figcaption className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h3 className="font-medium text-sm">{item.title}</h3>
                  <p className="text-muted-foreground text-xs">{copy.facts}</p>
                </figcaption>
                <p className="mt-1 text-muted-foreground text-xs">{item.audio}</p>
                <details className="mt-2 rounded-xl bg-muted/40 px-3 py-2">
                  <summary className="cursor-pointer font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                    {copy.promptLabel}
                  </summary>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground" lang="en">
                    {item.prompt}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.note}</p>
                  <p className="mt-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {copy.sampleLabel}
                  </p>
                </details>
              </figure>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            <a
              className="rounded-full border border-border px-4 py-2"
              href={getLocalizedPath("/seedance-2-5-vs-2-0", locale)}
            >
              {copy.compare}
            </a>
            <a
              className="rounded-full border border-border px-4 py-2"
              href="https://seed.bytedance.com/en/blog/one-take-creation-flexible-referencing-introducing-seedance-2-5"
              rel="noreferrer"
              target="_blank"
            >
              {copy.source}
            </a>
          </div>
        </section>
        <MarketingVideoGenerator
          className="mx-auto mt-6 mb-4 w-full scroll-mt-28"
          initialAspectRatio="16:9"
          initialDuration={15}
          initialPrompt={seedanceComparisons[0].prompt}
          initialResolution="720p"
          locale={locale}
          preview={
            preview ? { alt: copy.previewAlt, poster: preview.poster, src: preview.src } : undefined
          }
          promptPresets={examples}
        />
        <section className="mt-8 max-w-3xl">
          <p className="leading-7 text-muted-foreground">{copy.intro}</p>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">{copy.evidenceBody}</p>
        </section>
        <section className="mt-12 grid gap-12 border-t border-border pt-10 md:grid-cols-3">
          <div className="md:col-span-2">
            <p className="text-xs font-bold tracking-[0.16em] text-muted-foreground">
              {copy.workflowLabel}
            </p>
            <h2 className="mt-3 font-serif text-3xl md:text-4xl">{copy.workflowTitle}</h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {copy.workflowSteps.map(([title, body]) => (
                <div key={title}>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
                </div>
              ))}
            </div>
            <h2 className="mt-14 font-serif text-3xl">{copy.productionTitle}</h2>
            <p className="mt-4 leading-7 text-muted-foreground">{copy.productionBody}</p>
          </div>
          <div>
            <h2 className="font-serif text-3xl">{copy.limitsTitle}</h2>
            <ul className="mt-5 space-y-3 text-sm leading-6 text-muted-foreground">
              {copy.limits.map((limit) => (
                <li key={limit}>• {limit}</li>
              ))}
            </ul>
          </div>
        </section>
        <section className="mt-20 border-t border-border pt-12" id="faq">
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
        <section className="mt-16 border-t border-border pt-8" data-testid="related-models">
          <h2 className="font-serif text-2xl">{copy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {copy.related.map(([label, href]) => (
              <a href={getLocalizedPath(href, locale)} key={href}>
                {label} →
              </a>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
