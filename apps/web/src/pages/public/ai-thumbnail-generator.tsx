import { thumbnailStyleSchema } from "@repo/shared";
import { useMemo } from "react";
import { type MetaFunction, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingToolRunner } from "../../../marketing/components/marketing/MarketingToolRunner";
import type { MarketingPrompt, MarketingToolPage } from "../../../marketing/data";
import { thumbnailAssets, thumbnailCopy } from "../../../marketing/data/locales/thumbnail";
import {
  getLocalizedThumbnailExamples,
  thumbnailExampleCopy,
} from "../../../marketing/data/locales/thumbnail-examples";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";

// Preview only. Model-output acceptance and export validation precede SEO discovery.
export const handle = { indexable: false, marketing: true };
export const meta: MetaFunction = (args) => {
  const locale = getPublicLocale(args.location.pathname);
  const copy = thumbnailCopy[locale];
  return [
    { name: "robots", content: "noindex,nofollow" },
    ...(createPublicPageMeta({
      canonicalPath: "/ai-thumbnail-generator",
      title: `${copy.title} | Berryon`,
      description: copy.description,
      imagePath: thumbnailAssets[locale],
      includeAlternateLinks: false,
    })(args) ?? []),
  ];
};

const prompts: MarketingPrompt[] = [
  {
    slug: "thumbnail",
    title: "",
    description: "",
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "gpt-image-2.6-flare",
    compatibleModels: ["gpt-image-2.6-flare"],
    thumbnail: thumbnailAssets.en,
    aspectRatio: "16 / 9",
    prompt: "",
    suggestedParams: { aspectRatio: "16:9" },
    featured: false,
  },
];

export default function ThumbnailGeneratorPage() {
  const locale = getPublicLocale(useLocation().pathname);
  const copy = thumbnailCopy[locale];
  const examplesCopy = thumbnailExampleCopy[locale];
  const thumbnailExamples = getLocalizedThumbnailExamples(locale);
  const localizedPrompts = useMemo(
    () => prompts.map((prompt) => ({ ...prompt, thumbnail: thumbnailAssets[locale] })),
    [locale],
  );
  const page = useMemo<MarketingToolPage>(
    () => ({
      slug: "ai-thumbnail-generator",
      route: "/ai-thumbnail-generator",
      title: copy.title,
      description: copy.description,
      heroMode: "tool",
      primaryKeyword: "AI thumbnail generator",
      requiresReferenceImage: true,
      relatedTools: [],
      promptPresetIds: [],
      faqs: [],
      seo: {
        title: copy.title,
        description: copy.description,
        canonicalPath: "/ai-thumbnail-generator",
      },
    }),
    [copy],
  );
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <section className="mx-auto grid max-w-352 items-center gap-10 px-4 py-12 md:px-6 md:py-16 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="text-xs font-medium tracking-widest text-muted-foreground">
              {copy.preview}
            </p>
            <h1 className="mt-5 text-balance font-serif text-5xl leading-[1.05] md:text-6xl">
              {copy.title}
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-muted-foreground">
              {copy.description}
            </p>
            <Button asChild className="mt-8 rounded-full px-6">
              <a href="#marketing-tool-runner">{copy.start}</a>
            </Button>
            <a
              href="#thumbnail-examples"
              className="ml-5 inline-block py-3 text-sm underline underline-offset-4"
            >
              {examplesCopy.browse}
            </a>
          </div>
          <figure>
            <div className="grid grid-cols-3 items-start gap-3">
              {thumbnailExamples
                .filter((example) => ["01-dog", "03-cycling", "05-camera"].includes(example.id))
                .map((example, index) => (
                  <a
                    key={example.style}
                    href={`#example-${example.style}`}
                    className="space-y-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4"
                  >
                    <CdnImage
                      src={example.cover}
                      alt={example.title}
                      width={example.width}
                      height={example.height}
                      fetchPriority={index === 0 ? "high" : "auto"}
                      className="h-auto w-full rounded-lg"
                    />
                    <span className="block text-xs text-muted-foreground">
                      {copy.styles[example.style]}
                    </span>
                  </a>
                ))}
            </div>
            <figcaption className="mt-4 text-xs leading-5 text-muted-foreground">
              {examplesCopy.note}
            </figcaption>
          </figure>
        </section>
        <MarketingToolRunner
          key={locale}
          locale={locale}
          page={page}
          prompts={localizedPrompts}
          showHeader={false}
        />
        <section
          id="thumbnail-examples"
          className="mx-auto max-w-352 scroll-mt-24 px-4 py-16 md:px-6"
        >
          <h2 className="max-w-3xl text-balance font-serif text-3xl md:text-4xl">
            {examplesCopy.title}
          </h2>
          <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">
            {examplesCopy.description}
          </p>
          <nav className="mt-6 flex flex-wrap gap-x-5 gap-y-3" aria-label={copy.style}>
            {thumbnailStyleSchema.options.map((style) => (
              <a
                key={style}
                href={`#example-${style}`}
                className="text-sm underline underline-offset-4"
              >
                {copy.styles[style]}
              </a>
            ))}
          </nav>
          <div className="mt-12 space-y-16">
            {thumbnailStyleSchema.options.map((style, index) => (
              <section
                key={style}
                id={`example-${style}`}
                className="scroll-mt-24 border-t border-border pt-6"
              >
                <h3 className="text-2xl font-medium">
                  <span className="mr-3 text-muted-foreground">0{index + 1}</span>
                  {copy.styles[style]}
                </h3>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
                  {examplesCopy.details[style]}
                </p>
                <div className="mt-6 grid items-start gap-6 md:grid-cols-3">
                  {thumbnailExamples
                    .filter((example) => example.style === style)
                    .map((example) => (
                      <article key={example.id}>
                        <a
                          href={marketingAssetUrl(example.cover)}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`${examplesCopy.view}: ${example.title}`}
                        >
                          <CdnImage
                            src={example.cover}
                            alt={`${examplesCopy.cover}: ${example.title}`}
                            width={example.width}
                            height={example.height}
                            loading="lazy"
                            className="h-auto w-full rounded-lg"
                          />
                        </a>
                        <div className="mt-4 flex items-center gap-3">
                          <a
                            href={marketingAssetUrl(example.source)}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`${examplesCopy.source}: ${example.title}`}
                            className="shrink-0"
                          >
                            <CdnImage
                              src={example.source}
                              alt={`${examplesCopy.source}: ${example.title}`}
                              width={example.sourceWidth}
                              height={example.sourceHeight}
                              loading="lazy"
                              className="h-20 w-20 rounded object-contain"
                            />
                          </a>
                          <div className="min-w-0">
                            <h4 className="text-sm font-medium">{example.title}</h4>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {examplesCopy.source}
                            </p>
                            <a
                              href={example.photoUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs underline underline-offset-4"
                            >
                              {example.author} / Unsplash
                            </a>
                          </div>
                        </div>
                      </article>
                    ))}
                </div>
              </section>
            ))}
          </div>
          <p className="mt-10 text-xs leading-5 text-muted-foreground">{examplesCopy.note}</p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
