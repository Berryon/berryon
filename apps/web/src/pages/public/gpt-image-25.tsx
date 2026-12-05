import { useMemo } from "react";
import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { ImageComparisonSlider } from "@/components/public/image-comparison-slider";
import { Button } from "@/components/ui/button";
import {
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { getNewCanvasRoute } from "@/lib/routes";
import {
  Gpt25HeroMedia,
  Gpt25Showcase,
} from "../../../marketing/components/marketing/Gpt25Showcase";
import { MarketingToolRunner } from "../../../marketing/components/marketing/MarketingToolRunner";
import {
  gpt25Asset,
  gpt25Examples,
  gpt25ShowcaseExamples,
} from "../../../marketing/data/gpt-image-25";
import { gpt25Copy } from "../../../marketing/data/locales/gpt-image-25";
import { gpt25ShowcaseCopy } from "../../../marketing/data/locales/gpt-image-25-showcase";
import type { MarketingPrompt, MarketingToolPage } from "../../../marketing/data/schemas";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createBreadcrumbJsonLd } from "../../../marketing/lib/page-meta";

const getPageKind = (pathname: string) =>
  pathname.replace(/\/$/, "").endsWith("/sketch-to-image") ? "sketch" : "model";
export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const kind = getPageKind(args.location.pathname);
  const copy = gpt25Copy[getPublicLocale(args.location.pathname)][kind];
  return createPublicPageMeta({
    canonicalPath: kind === "sketch" ? "/sketch-to-image" : "/gpt-image-2-5",
    title: copy.seoTitle,
    description: copy.description,
    imagePath: gpt25Asset(kind === "sketch" ? "room-result" : "ibis-photo"),
  })(args);
};

export default function GptImage25Page() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const kind = getPageKind(pathname);
  const copy = gpt25Copy[locale];
  const content = copy[kind];
  const showcaseCopy = gpt25ShowcaseCopy[locale];
  const slug = kind === "sketch" ? "sketch-to-image" : "gpt-image-2-5";
  const route = `/${slug}`;
  const examples = useMemo(
    () =>
      gpt25Examples.slice(kind === "model" ? 0 : 2, kind === "model" ? 2 : 4).map((example) => {
        const index = gpt25Examples.indexOf(example);
        return { ...example, title: copy.names[index], note: copy.notes[index] };
      }),
    [copy, kind],
  );
  const prompts = useMemo(
    () =>
      [
        ...examples,
        ...(kind === "model"
          ? gpt25ShowcaseExamples.map((example, index) => ({
              ...example,
              title: showcaseCopy.names[index],
              note: showcaseCopy.notes[index],
            }))
          : []),
      ].map(
        (example): MarketingPrompt => ({
          slug: `gpt25-${example.id}`,
          title: example.title,
          description: example.note,
          mediaType: "image",
          category: ["product-photography"],
          recommendedModel: example.model,
          compatibleModels: ["gpt-image-2.5-flare", "gpt-image-2.5-sunburst"],
          thumbnail: gpt25Asset(example.after),
          aspectRatio: "1 / 1",
          prompt: example.prompt,
          suggestedParams: { aspectRatio: "1:1", outputs: 1 },
          featured: true,
        }),
      ),
    [examples, kind, showcaseCopy],
  );
  const page: MarketingToolPage = {
    slug,
    route,
    title: copy.runnerTitle,
    description: copy.runnerBody,
    heroMode: "reference-redraw",
    primaryKeyword: kind === "sketch" ? "sketch to image" : "GPT Image 2.5",
    requiresReferenceImage: kind === "sketch",
    relatedTools: ["ai-image-upscaler", "ai-background-remover"],
    promptPresetIds: kind === "model" ? [] : prompts.map((prompt) => prompt.slug),
    faqs: copy.faqs.map(([question, answer]) => ({ question, answer })),
    seo: { title: content.seoTitle, description: content.description, canonicalPath: route },
  };
  const schema = [
    createBreadcrumbJsonLd([{ name: content.title, path: route }], locale),
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: content.title,
      description: content.description,
      applicationCategory: "DesignApplication",
      operatingSystem: "Web",
      screenshot:
        kind === "model"
          ? gpt25ShowcaseExamples.map((example, index) => ({
              "@type": "ImageObject",
              contentUrl: marketingAssetUrl(gpt25Asset(example.after)),
              name: showcaseCopy.names[index],
              caption: showcaseCopy.alts[index],
              encodingFormat: "image/webp",
              width: 1024,
              height: 1024,
            }))
          : undefined,
      url: getLocalizedCanonical(route, pathname),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: page.faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: { "@type": "Answer", text: faq.answer },
      })),
    },
  ];

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <script
          type="application/ld+json"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static localized structured data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll("<", "\\u003c") }}
        />
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-12 md:px-6 md:pt-16">
          <div
            className={
              kind === "model"
                ? "grid items-center gap-10 lg:grid-cols-2 lg:gap-14"
                : "mx-auto max-w-3xl text-center"
            }
          >
            <div>
              <p className="text-sm text-muted-foreground">GPT Image 2.5 · Berryon</p>
              <h1 className="mt-5 text-balance font-serif text-4xl leading-tight md:text-5xl lg:text-6xl">
                {kind === "model" ? (
                  <>
                    <span className="block whitespace-nowrap">GPT Image 2.5</span>
                    <span className="mt-3 block text-balance text-3xl leading-tight md:text-4xl">
                      {content.title.replace(/^GPT Image 2\.5[：:]\s*/, "")}
                    </span>
                  </>
                ) : (
                  content.title
                )}
              </h1>
              <p className="mt-6 text-pretty text-lg leading-8 text-muted-foreground">
                {content.description}
              </p>
              <div
                className={`mt-8 flex flex-wrap gap-3 ${kind === "sketch" ? "justify-center" : ""}`}
              >
                <Button asChild>
                  <a href="#try">{copy.try}</a>
                </Button>
                <Button asChild variant="secondary">
                  <a href={getNewCanvasRoute({ starterCase: "sketch" })}>{copy.draw}</a>
                </Button>
              </div>
            </div>
            {kind === "model" ? <Gpt25HeroMedia locale={locale} /> : null}
          </div>
          {kind === "sketch" ? (
            <>
              <div className="mt-12 grid items-start gap-10 md:grid-cols-2">
                {examples.map((example, index) => (
                  <article key={example.id}>
                    <ImageComparisonSlider
                      before={{
                        src: gpt25Asset(example.before),
                        alt: `${example.title} — ${copy.before}`,
                        width: 1024,
                        height: 1024,
                        loading: index === 0 ? "eager" : "lazy",
                      }}
                      after={{
                        src: gpt25Asset(example.after),
                        alt: `${example.title} — ${copy.after}`,
                        width: 1024,
                        height: 1024,
                        loading: index === 0 ? "eager" : "lazy",
                      }}
                      beforeLabel={copy.before}
                      afterLabel={copy.after}
                      ariaLabel={copy.compare}
                    />
                    <h2 className="mt-5 font-serif text-2xl">{example.title}</h2>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{example.note}</p>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {example.model} · 1024 × 1024
                    </p>
                  </article>
                ))}
              </div>
              <p className="mx-auto mt-8 max-w-3xl text-center text-xs leading-6 text-muted-foreground">
                {copy.evidence}
              </p>
            </>
          ) : null}
        </section>
        {kind === "model" ? <Gpt25Showcase locale={locale} /> : null}
        <section id="try" className="scroll-mt-24 px-4 py-16 md:px-6">
          <MarketingToolRunner
            key={slug}
            locale={locale}
            page={page}
            presentation={kind === "model" ? "model" : "default"}
            prompts={prompts}
            showHeader={kind !== "model"}
            titleLevel="h2"
            referenceExamples={[
              ...examples,
              ...(kind === "model"
                ? [{ ...gpt25ShowcaseExamples[5], title: showcaseCopy.names[5] }]
                : []),
            ].map((example) => ({
              src: marketingAssetUrl(gpt25Asset(example.before)),
              label: `${copy.tryInput} · ${example.title}`,
              promptSlug: `gpt25-${example.id}`,
            }))}
          />
        </section>
        {kind === "model" ? (
          <section className="mx-auto max-w-5xl px-4 py-16 md:px-6">
            <h2 className="font-serif text-3xl">{copy.choose}</h2>
            <div className="mt-8 grid gap-8 md:grid-cols-2">
              {[
                [copy.flare, copy.flareBody],
                [copy.sunburst, copy.sunburstBody],
              ].map(([title, body]) => (
                <article key={title} className="border-t border-border pt-5">
                  <h3 className="text-lg font-medium">{title}</h3>
                  <p className="mt-3 leading-7 text-muted-foreground">{body}</p>
                </article>
              ))}
            </div>
          </section>
        ) : null}
        <section className="mx-auto max-w-5xl px-4 py-16 md:px-6">
          <h2 className="font-serif text-3xl">{copy.stepsTitle}</h2>
          <ol className="mt-8 grid list-inside list-decimal gap-8 md:grid-cols-3">
            {copy.steps.map((step) => (
              <li
                className="border-t border-border pt-5 leading-7 text-muted-foreground"
                key={step}
              >
                {step}
              </li>
            ))}
          </ol>
        </section>
        <section className="mx-auto max-w-3xl px-4 py-16 md:px-6">
          <h2 className="font-serif text-3xl">{copy.faqTitle}</h2>
          <dl className="mt-8 space-y-7">
            {page.faqs.map((faq) => (
              <div key={faq.question}>
                <dt className="font-medium">{faq.question}</dt>
                <dd className="mt-2 leading-7 text-muted-foreground">{faq.answer}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-12 flex flex-wrap gap-3">
            <Button asChild variant="secondary">
              <a
                href={getLocalizedPublicPath(
                  kind === "sketch" ? "/gpt-image-2-5" : "/sketch-to-image",
                  locale,
                )}
              >
                {kind === "sketch" ? copy.relatedModel : copy.relatedSketch}
              </a>
            </Button>
            <Button asChild>
              <a href={getNewCanvasRoute({ starterCase: "sketch" })}>{copy.draw}</a>
            </Button>
          </div>
          <p className="mt-10 text-sm text-muted-foreground">
            {copy.sources}:{" "}
            <a
              className="underline"
              href="https://openai.com/index/introducing-chatgpt-images-2-5/"
            >
              OpenAI
            </a>{" "}
            ·{" "}
            <a
              className="underline"
              href="https://docs.apimart.ai/cn/api-reference/images/gpt-image-2.5/generation"
            >
              APIMart
            </a>
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
