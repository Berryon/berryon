import type { AIModel, AspectRatio } from "@repo/shared";
import { type MetaFunction, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { CopyPromptButton } from "@/components/public/copy-prompt-button";
import { RelatedTools } from "@/components/public/tool-page-footer";
import { Button } from "@/components/ui/button";
import { generateMarketingToolImage } from "@/lib/marketing-tool-client";
import {
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingStyleTryout } from "../../../marketing/components/marketing/MarketingStyleTryout";
import { modelGeneratorCopy } from "../../../marketing/components/marketing/marketing-model-generator-copy";
import { getMarketingModelName } from "../../../marketing/components/marketing/marketing-model-routing";
import { getLocalizedModelPages } from "../../../marketing/data";
import {
  GPT_IMAGE_2_OG_SRC,
  gptImage2Lookbook,
  gptImage2StillSpec,
} from "../../../marketing/data/gpt-image-2-lookbook";
import {
  getGptImage2TryoutStarter,
  gptImage2TryoutStyles,
} from "../../../marketing/data/gpt-image-2-tryout-styles";
import { commonCopy } from "../../../marketing/data/locales/common";
import { gptImage2EditorialCopy } from "../../../marketing/data/locales/gpt-image-2-pilot";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import {
  createBreadcrumbJsonLd,
  createFaqJsonLd,
  type JsonLd,
} from "../../../marketing/lib/page-meta";
import { siteUrl } from "../../../marketing/lib/routes";

const supportedAspectRatios = ["1:1", "4:5", "9:16", "16:9", "3:2", "2:3"] as const;
const heroStill = gptImage2Lookbook[0];
const stripStills = gptImage2Lookbook.slice(1);

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const locale = getPublicLocale(args.location.pathname);
  const page = getLocalizedModelPages(locale).find((candidate) => candidate.slug === "gpt-image-2");
  if (!page) return [];
  return createPublicPageMeta({
    canonicalPath: page.route,
    title: page.seo.title,
    description: page.seo.description,
    imagePath: GPT_IMAGE_2_OG_SRC,
  })(args);
};

export default function GptImage2Page() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const page = getLocalizedModelPages(locale).find((candidate) => candidate.slug === "gpt-image-2");
  if (!page) return null;

  const editorial = gptImage2EditorialCopy[locale];
  const prompts = [getGptImage2TryoutStarter(locale)];
  const pageUrl = getLocalizedCanonical(page.route, pathname);
  const marketingModelName = getMarketingModelName(page.modelId);
  const freeAnswer = page.faqs[0]?.answer ?? "";
  const apiAnswer = page.faqs[2]?.answer ?? "";
  const jsonLd: JsonLd[] = [
    createBreadcrumbJsonLd([{ name: "GPT Image 2", path: page.route }], locale),
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      "@id": `${pageUrl}#model`,
      name: marketingModelName,
      description: page.description,
      url: pageUrl,
      applicationCategory: "DesignApplication",
      operatingSystem: "Web",
      featureList: page.bestFor,
      screenshot: gptImage2Lookbook.map((still) => ({
        "@type": "ImageObject",
        contentUrl: absoluteAssetUrl(still.src),
        name: editorial.cards[still.id].title,
        caption: editorial.cards[still.id].alt,
        encodingFormat: "image/webp",
        width: still.width,
        height: still.height,
      })),
      sameAs: page.referenceLinks.map((reference) => reference.href),
      citation: page.referenceLinks.map((reference) => ({
        "@type": "CreativeWork",
        name: reference.title,
        url: reference.href,
      })),
      potentialAction: {
        "@type": "CreateAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${pageUrl}#model-generator`,
        },
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      "@id": `${pageUrl}#prompts`,
      name: editorial.promptTitle,
      mainEntityOfPage: pageUrl,
      itemListElement: gptImage2Lookbook.map((still, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "CreativeWork",
          name: editorial.cards[still.id].title,
          description: editorial.cards[still.id].caption,
          image: absoluteAssetUrl(still.src),
          text: still.prompt,
        },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      "@id": `${pageUrl}#overview`,
      headline: editorial.overviewTitle,
      description: editorial.overviewBody,
      url: pageUrl,
      about: {
        "@type": "SoftwareApplication",
        name: marketingModelName,
      },
      citation: editorial.sources.map((source) => source.href),
    },
    createFaqJsonLd(page.faqs),
  ];

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1} data-pilot-page="model">
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static schema data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replaceAll("<", "\\u003c"),
          }}
          type="application/ld+json"
        />

        <section
          className="mx-auto max-w-6xl px-4 pt-8 pb-6 md:px-6 md:pt-12"
          data-testid="gpt-image-2-evidence"
        >
          <CdnImage
            alt={editorial.cards.terrace.alt}
            className="aspect-video w-full rounded-xl object-cover"
            fetchPriority="high"
            height={heroStill.height}
            src={heroStill.src}
            width={heroStill.width}
          />
          <div className="mt-8 grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <p className="text-sm text-muted-foreground">OpenAI · GPT Image 2</p>
              <h1 className="mt-3 text-balance font-serif text-4xl leading-tight md:text-6xl">
                GPT Image 2
              </h1>
              <p className="mt-3 font-serif text-2xl leading-tight md:text-3xl">{page.title}</p>
              <p className="mt-4 max-w-2xl text-pretty text-lg leading-8 text-muted-foreground">
                {page.description}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <a href="#model-generator">{editorial.tryCta}</a>
              </Button>
              <Button asChild variant="secondary">
                <a href="/app">{commonCopy[locale].nav.openCanvas}</a>
              </Button>
            </div>
          </div>
          <ul
            className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3"
            data-testid="gpt-image-2-proof-strip"
          >
            {stripStills.map((still) => {
              const card = editorial.cards[still.id];
              return (
                <li key={still.id}>
                  <a className="block" href={`#prompt-${still.id}`}>
                    <CdnImage
                      alt={card.alt}
                      className="w-full rounded-xl object-cover"
                      height={still.height}
                      src={still.src}
                      style={{ aspectRatio: `${still.width} / ${still.height}` }}
                      width={still.width}
                    />
                    <span className="mt-2 block text-sm font-medium">{card.title}</span>
                  </a>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-sm text-muted-foreground">{editorial.heroCaption}</p>
          <p className="mt-1 text-sm text-muted-foreground">{editorial.proofCaption}</p>
        </section>

        <section className="mx-auto w-full max-w-5xl px-4 pt-8 md:px-6">
          <p className="text-sm text-muted-foreground">{editorial.tryEyebrow}</p>
          <h2 className="mt-3 font-serif text-3xl leading-tight md:text-4xl" id="model-try-title">
            {editorial.tryTitle}
          </h2>
          <p className="mt-4 max-w-3xl text-pretty leading-7 text-muted-foreground">
            {editorial.tryBody}
          </p>
          <p className="mt-5 max-w-3xl rounded-lg bg-muted/45 px-4 py-3 text-muted-foreground text-sm leading-6">
            {editorial.tryBoundary}
          </p>
        </section>

        <MarketingStyleTryout
          copy={modelGeneratorCopy[locale]}
          generate={generateMarketingToolImage}
          locale={locale}
          modelId={page.modelId as AIModel}
          page={page}
          prompts={prompts}
          styles={gptImage2TryoutStyles}
          supportedAspectRatios={supportedAspectRatios as readonly AspectRatio[]}
        />

        <section
          className="mx-auto w-full max-w-6xl px-4 py-16 md:px-6"
          data-testid="gpt-image-2-prompts"
          id="prompts"
        >
          <p className="text-sm text-muted-foreground">{editorial.promptEyebrow}</p>
          <h2 className="mt-3 font-serif text-3xl leading-tight md:text-4xl">
            {editorial.promptTitle}
          </h2>
          <p className="mt-4 max-w-3xl leading-7 text-muted-foreground">{editorial.promptBody}</p>
          <p className="mt-2 text-sm text-muted-foreground">{editorial.promptLanguage}</p>
          <div className="mt-10 grid gap-12 md:grid-cols-2">
            {gptImage2Lookbook.map((still) => {
              const card = editorial.cards[still.id];
              return (
                <article id={`prompt-${still.id}`} key={still.id}>
                  <CdnImage
                    alt={card.alt}
                    className="w-full rounded-xl object-cover"
                    height={still.height}
                    loading={still.id === "terrace" ? "eager" : "lazy"}
                    src={still.src}
                    style={{ aspectRatio: `${still.width} / ${still.height}` }}
                    width={still.width}
                  />
                  <h3 className="mt-4 font-medium text-lg">{card.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{card.caption}</p>
                  <p className="mt-4 rounded-lg bg-muted/45 px-4 py-3 text-sm leading-6">
                    {still.prompt}
                  </p>
                  <div className="mt-3">
                    <CopyPromptButton
                      text={still.prompt}
                      label={editorial.copyPrompt}
                      locale={locale}
                    />
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">{gptImage2StillSpec(still)}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section
          className="mx-auto w-full max-w-5xl px-4 py-8 md:px-6"
          data-testid="gpt-image-2-free"
          id="free"
        >
          <h2 className="font-serif text-3xl leading-tight md:text-4xl">{editorial.freeTitle}</h2>
          <p className="mt-4 max-w-3xl leading-7 text-muted-foreground">{freeAnswer}</p>
          <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">{apiAnswer}</p>
        </section>

        <section
          aria-labelledby="model-overview-title"
          className="mx-auto w-full max-w-5xl px-4 py-12 md:px-6"
          id="model-overview"
        >
          <h2 className="font-serif text-3xl leading-tight md:text-4xl" id="model-overview-title">
            {editorial.overviewTitle}
          </h2>
          <p className="mt-5 max-w-3xl leading-7 text-muted-foreground">{editorial.overviewBody}</p>
        </section>

        <section className="mx-auto w-full max-w-5xl px-4 py-8 md:px-6">
          <h2 className="font-serif text-3xl leading-tight md:text-4xl">{editorial.limitsTitle}</h2>
          <div className="mt-8 grid gap-8 md:grid-cols-2">
            {page.limits.map((limit) => (
              <article className="border-border border-t pt-5" key={limit.title}>
                <h3 className="font-medium text-lg">{limit.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-7">{limit.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto w-full max-w-5xl px-4 py-12 md:px-6" data-testid="faq-block">
          <h2 className="font-serif text-3xl leading-tight md:text-4xl">{editorial.faqTitle}</h2>
          <div className="mt-8 border-border border-t">
            {page.faqs.map((faq) => (
              <details className="border-border border-b py-4" key={faq.question}>
                <summary className="cursor-pointer font-medium">{faq.question}</summary>
                <p className="mt-3 text-muted-foreground text-sm leading-7">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section aria-labelledby="model-sources-title" className="border-border border-y">
          <div className="mx-auto w-full max-w-5xl px-4 py-16 md:px-6">
            <h2 className="font-serif text-3xl leading-tight md:text-4xl" id="model-sources-title">
              {editorial.sourcesTitle}
            </h2>
            <p className="mt-4 max-w-3xl text-muted-foreground text-sm leading-6">
              {editorial.sourcesBody}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="secondary">
                <a href={getLocalizedPublicPath("/gpt-image-2-vs-nano-banana-2", locale)}>
                  {editorial.compareLabel}
                </a>
              </Button>
              <Button asChild variant="secondary">
                <a href={getLocalizedPublicPath("/gpt-image-2-5", locale)}>
                  {editorial.gpt25Label}
                </a>
              </Button>
            </div>
            <div className="mt-10 border-border/80 border-t">
              {editorial.sources.map((source, index) => (
                <a
                  className="group grid gap-3 border-border/80 border-b py-5 hover:text-primary sm:grid-cols-[2rem_1fr_auto] sm:items-center"
                  href={source.href}
                  key={source.href}
                  rel="noreferrer"
                  target="_blank"
                >
                  <span className="font-mono text-muted-foreground text-xs">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span>
                    <span className="block font-semibold">{source.title}</span>
                    <span className="mt-1 block text-muted-foreground text-xs">{source.meta}</span>
                  </span>
                  <span aria-hidden="true">↗</span>
                </a>
              ))}
            </div>
          </div>
        </section>

        <RelatedTools locale={locale} page={page} />
      </main>
      <PublicFooter />
    </div>
  );
}

function absoluteAssetUrl(src: string) {
  return new URL(marketingAssetUrl(src), siteUrl("/")).href;
}
