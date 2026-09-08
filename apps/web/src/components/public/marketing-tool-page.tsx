import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { getPublicLocale } from "@/lib/public-locale";
import { useLocation } from "react-router";
import { MarketingToolRunner } from "../../../marketing/components/marketing/MarketingToolRunner";
import {
  type MarketingToolPage as ToolPageData,
  getPromptsBySlugs,
  getToolPageBySlug,
} from "../../../marketing/data";
import { getInternalToolPrompts } from "../../../marketing/data/internal-tool-prompts";
import { componentCopy } from "../../../marketing/data/locales/components";
import { getLogoStylePrompts } from "../../../marketing/data/logo-styles";
import {
  getToolPageExampleSection,
  getToolPageGallerySection,
} from "../../../marketing/data/tool-page-examples";
import type { MarketingLocale } from "../../../marketing/lib/i18n";
import { createToolPageJsonLd } from "../../../marketing/lib/tool-page-json-ld";
import { ImageComparisonSlider } from "./image-comparison-slider";
import { StyleCollectionLink } from "./style-collection-link";
import { ToolExampleSections } from "./tool-example-sections";
import { RelatedTools, ToolPageFaq } from "./tool-page-footer";
import { ToolStandardSections } from "./tool-standard-sections";

export function MarketingToolPage({ toolSlug }: { toolSlug: string }) {
  const locale = getPublicLocale(useLocation().pathname);
  const page = getToolPageBySlug(toolSlug, locale);
  if (!page) throw new Error(`Unknown marketing tool: ${toolSlug}`);
  const internalPrompts = getInternalToolPrompts(page.slug);
  let prompts = getPromptsBySlugs(page.promptPresetIds);
  if (page.slug === "ai-logo-generator") prompts = getLogoStylePrompts();
  else if (internalPrompts.length) prompts = internalPrompts;
  const hasSeparateHero =
    page.slug === "ai-character-sheet-generator" ||
    page.slug === "ai-vintage-poster-maker" ||
    page.slug === "ai-risograph-generator" ||
    page.slug === "ai-cyanotype-generator" ||
    page.slug === "cut-paper-collage-maker";
  const jsonLd = createToolPageJsonLd({
    locale,
    page,
    prompts: page.slug === "ai-logo-generator" || internalPrompts.length ? [] : prompts,
    structuredDataMode: internalPrompts.length ? "operation" : "prompt",
    usesInlineToolRunner: true,
  });
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main>
        {(page.slug === "ai-vintage-poster-maker" || page.slug === "cut-paper-collage-maker") && (
          <StyleCollectionLink locale={locale} />
        )}
        <ToolPageHero page={page} locale={locale} />
        <MarketingToolRunner
          key={page.slug}
          locale={locale}
          page={page}
          prompts={prompts}
          showHeader={!hasSeparateHero}
        />
        <ToolExampleSections page={page} locale={locale} />
        <ToolStandardSections page={page} locale={locale} />
        <ToolPageFaq page={page} locale={locale} />
        <RelatedTools page={page} locale={locale} />
      </main>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: trusted static schema data
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replaceAll("<", "\\u003c") }}
      />
      <PublicFooter />
    </div>
  );
}

function ToolPageHero({ page, locale }: { page: ToolPageData; locale: MarketingLocale }) {
  const copy = componentCopy[locale];
  const buttonClass = "h-11 rounded-full border-0 px-5 py-0 font-medium text-sm";
  const primaryButtonClass = `${buttonClass} bg-primary text-primary-foreground hover:bg-black`;
  const secondaryButtonClass = `${buttonClass} bg-black/6 text-foreground hover:bg-black/10`;
  const badgeClass =
    "inline-flex rounded-md border border-border bg-muted px-2.5 py-1 font-bold text-[0.68rem] text-muted-foreground";
  if (page.slug === "ai-character-sheet-generator") {
    const example = getToolPageGallerySection(page.slug, locale)?.examples.find(
      (item) => item.src === "/character-sheet-examples/fantasy-ranger.webp",
    );
    if (!example) throw new Error("Character sheet hero example is missing");
    return (
      <section
        className="mx-auto grid w-full max-w-352 gap-10 px-4 py-10 md:px-6 md:py-14 lg:grid-cols-[0.76fr_1.24fr] lg:items-center"
        data-testid="character-sheet-hero"
      >
        <div>
          <span className={badgeClass}>{page.primaryKeyword}</span>
          <h1 className="mt-5 max-w-3xl font-serif text-5xl leading-[0.92] tracking-tighter md:text-6xl xl:text-7xl">
            {page.title}
          </h1>
          <p className="mt-6 max-w-2xl text-muted-foreground text-lg leading-8">
            {page.description}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild className={primaryButtonClass}>
              <a href="#marketing-tool-runner">{copy.marketingToolRunner.generateResult}</a>
            </Button>
            <Button asChild variant="secondary" className={secondaryButtonClass}>
              <a href="#ai-character-sheet-generator-examples">{copy.toolHero.seeExamples}</a>
            </Button>
          </div>
        </div>
        <figure className="grid gap-4 border-border border-y py-4 md:grid-cols-[minmax(0,1fr)_13rem]">
          <div className="aspect-3/2 overflow-hidden rounded-2xl border border-border bg-muted">
            <img
              src={example.src}
              alt={example.alt}
              className="h-full w-full object-cover"
              decoding="async"
              fetchPriority="high"
              loading="eager"
              width={1536}
              height={1024}
            />
          </div>
          <figcaption className="flex flex-col justify-center border-border border-t pt-4 md:border-t-0 md:border-l md:pl-4 md:pt-0">
            <p className="font-semibold text-lg">{example.title}</p>
            <p className="mt-2 font-medium text-sm leading-6">{example.structure}</p>
            <p className="mt-4 text-muted-foreground text-sm leading-6">{example.note}</p>
          </figcaption>
        </figure>
      </section>
    );
  }
  if (page.slug === "ai-vintage-poster-maker") {
    const section = getToolPageExampleSection(page.slug, locale);
    const example = section?.examples[0];
    if (!section || !example) throw new Error("Vintage poster hero example is missing");
    return (
      <section
        className="mx-auto grid w-full max-w-352 gap-10 px-4 py-10 md:px-6 md:py-16 lg:grid-cols-[1.08fr_0.92fr] lg:items-center"
        data-testid="vintage-poster-hero"
      >
        <div className="order-2 border-border border-y py-4 lg:order-1">
          <ImageComparisonSlider
            before={{ src: example.beforeSrc, alt: example.beforeAlt, loading: "eager" }}
            after={{ src: example.afterSrc, alt: example.afterAlt, loading: "eager" }}
            beforeLabel={section.beforeLabel}
            afterLabel={section.afterLabel}
            ariaLabel={`${page.title}: ${section.beforeLabel} to ${section.afterLabel}`}
            aspectRatio="4 / 3"
            className="border border-border"
          />
        </div>
        <div className="order-1 lg:order-2">
          <span className={badgeClass}>{page.primaryKeyword}</span>
          <h1 className="mt-5 max-w-3xl font-serif text-5xl leading-[0.9] tracking-[-0.055em] md:text-7xl">
            {page.title}
          </h1>
          <p className="mt-6 max-w-2xl text-muted-foreground text-lg leading-8">
            {page.description}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild className={primaryButtonClass}>
              <a href="#marketing-tool-runner">{copy.marketingToolRunner.generateResult}</a>
            </Button>
            <Button asChild variant="secondary" className={secondaryButtonClass}>
              <a href="#ai-vintage-poster-maker-examples">{copy.toolHero.seeExamples}</a>
            </Button>
          </div>
        </div>
      </section>
    );
  }
  if (page.slug === "ai-risograph-generator") {
    const section = getToolPageExampleSection(page.slug, locale);
    const example = section?.examples[0];
    if (!section || !example) throw new Error("Risograph hero example is missing");
    return (
      <section
        className="mx-auto grid w-full max-w-352 gap-10 px-4 py-10 md:px-6 md:py-16 lg:grid-cols-[1.08fr_0.92fr] lg:items-center"
        data-testid="risograph-hero"
      >
        <div className="order-2 border-border border-y py-4 lg:order-1">
          <ImageComparisonSlider
            before={{ src: example.beforeSrc, alt: example.beforeAlt, loading: "eager" }}
            after={{ src: example.afterSrc, alt: example.afterAlt, loading: "eager" }}
            beforeLabel={section.beforeLabel}
            afterLabel={section.afterLabel}
            ariaLabel={`${page.title}: ${section.beforeLabel} to ${section.afterLabel}`}
            aspectRatio="4 / 3"
            className="border border-border"
          />
        </div>
        <div className="order-1 lg:order-2">
          <span className={badgeClass}>{page.primaryKeyword}</span>
          <h1 className="mt-5 max-w-3xl font-serif text-5xl leading-[0.9] tracking-[-0.055em] md:text-7xl">
            {page.title}
          </h1>
          <p className="mt-6 max-w-2xl text-muted-foreground text-lg leading-8">
            {page.description}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild className={primaryButtonClass}>
              <a href="#marketing-tool-runner">{copy.marketingToolRunner.generateResult}</a>
            </Button>
            <Button asChild variant="secondary" className={secondaryButtonClass}>
              <a href="#ai-risograph-generator-examples">{copy.toolHero.seeExamples}</a>
            </Button>
          </div>
        </div>
      </section>
    );
  }
  if (page.slug === "ai-cyanotype-generator") {
    const section = getToolPageExampleSection(page.slug, locale);
    const example = section?.examples[0];
    if (!section || !example) throw new Error("Cyanotype hero example is missing");
    return (
      <section
        className="mx-auto grid w-full max-w-352 gap-10 px-4 py-10 md:px-6 md:py-16 lg:grid-cols-[1.08fr_0.92fr] lg:items-center"
        data-testid="cyanotype-hero"
      >
        <div className="order-2 border-border border-y py-4 lg:order-1">
          <ImageComparisonSlider
            before={{ src: example.beforeSrc, alt: example.beforeAlt, loading: "eager" }}
            after={{ src: example.afterSrc, alt: example.afterAlt, loading: "eager" }}
            beforeLabel={section.beforeLabel}
            afterLabel={section.afterLabel}
            ariaLabel={`${page.title}: ${section.beforeLabel} to ${section.afterLabel}`}
            aspectRatio="4 / 3"
            className="border border-border"
          />
        </div>
        <div className="order-1 lg:order-2">
          <span className={badgeClass}>{page.primaryKeyword}</span>
          <h1 className="mt-5 max-w-3xl font-serif text-5xl leading-[0.9] tracking-[-0.055em] md:text-7xl">
            {page.title}
          </h1>
          <p className="mt-6 max-w-2xl text-muted-foreground text-lg leading-8">
            {page.description}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild className={primaryButtonClass}>
              <a href="#marketing-tool-runner">{copy.marketingToolRunner.generateResult}</a>
            </Button>
            <Button asChild variant="secondary" className={secondaryButtonClass}>
              <a href="#ai-cyanotype-generator-examples">{copy.toolHero.seeExamples}</a>
            </Button>
          </div>
        </div>
      </section>
    );
  }
  if (page.slug !== "cut-paper-collage-maker") return null;
  return (
    <section className="mx-auto grid w-full max-w-352 gap-10 px-4 py-10 md:px-6 md:py-16 lg:grid-cols-[1.08fr_0.92fr] lg:items-center">
      <div className="order-2 border-border border-y py-4 lg:order-1">
        <ImageComparisonSlider
          before={{
            src: "/style-collection/collage-before.webp",
            alt: `${page.title} source photograph`,
            loading: "eager",
          }}
          after={{
            src: "/style-collection/collage-after.webp",
            alt: `${page.title} example result`,
            loading: "eager",
          }}
          beforeLabel={copy.marketingToolRunner.fixedStyle.source}
          afterLabel={copy.marketingToolRunner.result}
          ariaLabel={`${page.title}: ${copy.marketingToolRunner.fixedStyle.source} to ${copy.marketingToolRunner.result}`}
          aspectRatio="4 / 5"
          className="border border-border"
        />
      </div>
      <div className="order-1 lg:order-2">
        <span className={badgeClass}>{page.primaryKeyword}</span>
        <h1 className="mt-5 max-w-3xl font-serif text-5xl leading-[0.9] tracking-[-0.055em] md:text-7xl">
          {page.title}
        </h1>
        <p className="mt-6 max-w-2xl text-muted-foreground text-lg leading-8">{page.description}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild className={primaryButtonClass}>
            <a href="#marketing-tool-runner">{copy.marketingToolRunner.fixedStyle.generate}</a>
          </Button>
          <Button asChild variant="secondary" className={secondaryButtonClass}>
            <a href="#cut-paper-collage-maker-examples">{copy.toolHero.seeExamples}</a>
          </Button>
        </div>
      </div>
    </section>
  );
}
