import { useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { getPublicLocale } from "@/lib/public-locale";
import { MarketingToolRunner } from "../../../marketing/components/marketing/MarketingToolRunner";
import {
  getPromptsBySlugs,
  getToolPageBySlug,
  getToolPageStandardSections,
  type MarketingToolPage as ToolPageData,
} from "../../../marketing/data";
import { bigHeadPhotoSlug } from "../../../marketing/data/big-head-photo";
import {
  characterSheetProofAssets,
  getCharacterSheetProofCopy,
} from "../../../marketing/data/character-sheet-proof";
import {
  getDesignStyleExamples,
  getDesignStyleTryExampleLabel,
} from "../../../marketing/data/design-style-tools";
import { futureArtSlug } from "../../../marketing/data/future-art";
import { getInternalToolPrompts } from "../../../marketing/data/internal-tool-prompts";
import { componentCopy } from "../../../marketing/data/locales/components";
import { getLogoStylePrompts } from "../../../marketing/data/logo-styles";
import { photoArtSlugs } from "../../../marketing/data/photo-art-tools";
import { retroPosterSlug } from "../../../marketing/data/retro-geometric-poster";
import { styleCollection } from "../../../marketing/data/style-collection";
import {
  getToolPageExampleSection,
  getToolPageGallerySection,
} from "../../../marketing/data/tool-page-examples";
import type { MarketingLocale } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createToolPageJsonLd } from "../../../marketing/lib/tool-page-json-ld";
import { AgeFilterHero } from "./age-filter-hero";
import { DesignStyleGallery } from "./design-style-gallery";
import { DreamcoreVideoExamples } from "./dreamcore-video-examples";
import { ImageComparisonSlider } from "./image-comparison-slider";
import { LogoGeneratorExamples, LogoGeneratorHero } from "./logo-generator-showcase";
import { RetroPosterHero } from "./retro-poster-hero";
import { StyleCollectionLink } from "./style-collection-link";
import { ToolExampleSections } from "./tool-example-sections";
import { RelatedTools, ToolPageFaq } from "./tool-page-footer";
import { ToolStandardSections } from "./tool-standard-sections";

export function MarketingToolPage({ toolSlug }: { toolSlug: string }) {
  const locale = getPublicLocale(useLocation().pathname);
  const page = getToolPageBySlug(toolSlug, locale);
  if (!page) throw new Error(`Unknown marketing tool: ${toolSlug}`);
  const internalPrompts = getInternalToolPrompts(page.slug, locale);
  const designExamples = getDesignStyleExamples(page.slug, locale)?.examples ?? [];
  const designExample = designExamples[0];
  const briefPage = page.heroMode === "creative-brief";
  const pageExampleSection = getToolPageExampleSection(page.slug, locale);
  const referenceExample =
    briefPage ||
    page.slug === retroPosterSlug ||
    page.slug === "ai-product-photography" ||
    page.slug === "photo-restoration"
      ? pageExampleSection?.examples[0]
      : designExample;
  const fallbackPromptSlug = page.promptPresetIds[0] ?? internalPrompts[0]?.slug ?? page.slug;
  const runnerReferenceExamples =
    page.slug === "ai-dreamcore-generator" && designExamples.length > 0
      ? designExamples.slice(0, 3).map((example) => ({
          src: marketingAssetUrl(example.beforeSrc),
          label: example.title,
          promptSlug: fallbackPromptSlug,
        }))
      : referenceExample
        ? [
            {
              src: marketingAssetUrl(referenceExample.beforeSrc),
              label: getDesignStyleTryExampleLabel(locale),
              promptSlug: fallbackPromptSlug,
            },
          ]
        : undefined;
  let prompts = getPromptsBySlugs(page.promptPresetIds);
  if (page.slug === "ai-logo-generator") prompts = getLogoStylePrompts(locale);
  else if (internalPrompts.length) prompts = internalPrompts;
  const isCharacterSheet = page.slug === "ai-character-sheet-generator";
  const isWatermarkRemover = page.slug === "ai-watermark-remover";
  const hasSeparateHero =
    briefPage ||
    page.slug === retroPosterSlug ||
    page.slug === "ai-logo-generator" ||
    photoArtSlugs.some((slug) => slug === page.slug) ||
    isCharacterSheet ||
    page.slug === "ai-age-filter" ||
    page.slug === "bald-filter" ||
    page.slug === "buzz-cut-filter" ||
    page.slug === "ai-product-photography" ||
    page.slug === "photo-restoration" ||
    page.slug === "ai-dreamcore-generator" ||
    page.slug === "ai-vintage-poster-maker" ||
    page.slug === "ai-risograph-generator" ||
    page.slug === "ai-cyanotype-generator" ||
    page.slug === "ai-stipple-generator" ||
    page.slug === "ai-woodcut-generator" ||
    page.slug === "ai-etching-generator" ||
    page.slug === "ai-linocut-generator" ||
    page.slug === "ai-silkscreen-generator" ||
    page.slug === "cut-paper-collage-maker" ||
    page.slug === "ai-watermark-remover" ||
    page.slug === bigHeadPhotoSlug;
  const usesUploadInstructions =
    page.slug === "ai-character-sheet-generator" || internalPrompts.length > 0;
  let exampleSectionPart: "comparisons" | "all" | "gallery" = "all";
  if (isCharacterSheet) exampleSectionPart = "comparisons";
  if (briefPage) exampleSectionPart = page.slug === futureArtSlug ? "all" : "gallery";
  const jsonLd = createToolPageJsonLd({
    locale,
    page,
    prompts: page.slug === "ai-logo-generator" || usesUploadInstructions ? [] : prompts,
    structuredDataMode: usesUploadInstructions ? "operation" : "prompt",
    usesInlineToolRunner: true,
  });
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        {styleCollection.some((style) => style.route === page.route) && (
          <StyleCollectionLink locale={locale} route={page.route} />
        )}
        <ToolPageHero page={page} locale={locale} />
        {isCharacterSheet ? <CharacterSheetTurnaround locale={locale} /> : null}
        {isCharacterSheet ? (
          <ToolExampleSections locale={locale} page={page} part="gallery" />
        ) : null}
        <MarketingToolRunner
          key={page.slug === "ai-age-filter" ? `${page.slug}:${locale}` : page.slug}
          locale={locale}
          page={page}
          prompts={prompts}
          showHeader={!hasSeparateHero}
          referenceExamples={runnerReferenceExamples}
        />
        {page.slug === "ai-logo-generator" ? <LogoGeneratorExamples locale={locale} /> : null}
        {page.slug !== "ai-logo-generator" && !isWatermarkRemover ? (
          <ToolExampleSections locale={locale} page={page} part={exampleSectionPart} />
        ) : null}
        {page.slug === "ai-dreamcore-generator" ? <DreamcoreVideoExamples locale={locale} /> : null}
        <ToolStandardSections
          folded={isCharacterSheet || isWatermarkRemover}
          locale={locale}
          omitUseCases={isCharacterSheet}
          page={page}
        />
        <ToolPageFaq
          collapsed={isCharacterSheet || isWatermarkRemover}
          locale={locale}
          page={page}
        />
        {designExample ? (
          <DesignStyleGallery locale={locale} source="ai_style_tool" currentRoute={page.route} />
        ) : null}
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

function CharacterSheetTurnaround({ locale }: { locale: MarketingLocale }) {
  const proof = getCharacterSheetProofCopy(locale);
  const sections = getToolPageStandardSections("ai-character-sheet-generator", locale);
  return (
    <section
      className="mx-auto w-full max-w-352 px-4 pb-2 md:px-6"
      data-testid="tool-standard-sections"
      id="examples"
    >
      <h2 className="max-w-3xl font-serif text-3xl leading-tight md:text-4xl">
        {proof.turnaroundTitle}
      </h2>
      <div className="mt-4 grid border-border/75 border-t md:grid-cols-3">
        {sections.useCases.map((item) => (
          <article
            className="border-border/75 border-b py-5 md:px-5 md:not-last:border-r"
            key={item.title}
          >
            <h3 className="font-medium text-sm leading-6">{item.title}</h3>
            <p className="mt-3 text-muted-foreground text-sm leading-6">{item.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function ToolPageHero({ page, locale }: { page: ToolPageData; locale: MarketingLocale }) {
  const copy = componentCopy[locale];
  if (page.slug === retroPosterSlug) return <RetroPosterHero locale={locale} />;
  if (page.slug === "ai-logo-generator")
    return <LogoGeneratorHero locale={locale} title={page.title} />;
  if (page.slug === "ai-age-filter") return <AgeFilterHero page={page} locale={locale} />;
  if (page.slug === "bald-filter" || page.slug === "buzz-cut-filter")
    return <PortraitFilterHero locale={locale} page={page} />;
  const buttonClass = "h-11 rounded-full border-0 px-5 py-0 font-medium text-sm";
  const primaryButtonClass = `${buttonClass} bg-primary text-primary-foreground hover:bg-black`;
  const secondaryButtonClass = `${buttonClass} bg-black/6 text-foreground hover:bg-black/10`;
  const badgeClass =
    "inline-flex rounded-md border border-border bg-muted px-2.5 py-1 font-bold text-[0.68rem] text-muted-foreground";
  if (page.slug === "ai-character-sheet-generator") {
    const example = getToolPageGallerySection(page.slug, locale)?.examples.find(
      (item) => item.src === characterSheetProofAssets.sheetSrc,
    );
    const proof = getCharacterSheetProofCopy(locale);
    if (!example) throw new Error("Character sheet hero example is missing");
    return (
      <section
        className="mx-auto w-full max-w-352 px-4 py-6 md:px-6 md:py-8"
        data-testid="character-sheet-hero"
      >
        <div className="flex items-end gap-3 md:gap-5" data-testid="character-sheet-proof">
          <figure className="w-[32%] max-w-52 shrink-0">
            <p className="mb-2 font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {proof.sourceLabel}
            </p>
            <div className="overflow-hidden rounded-2xl border border-border bg-muted">
              <CdnImage
                alt={proof.sourceAlt}
                className="aspect-4/5 w-full object-contain"
                decoding="async"
                height={characterSheetProofAssets.sourceHeight}
                loading="eager"
                src={characterSheetProofAssets.sourceSrc}
                width={characterSheetProofAssets.sourceWidth}
              />
            </div>
          </figure>
          <figure className="min-w-0 flex-1">
            <p className="mb-2 font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {proof.sheetLabel}
            </p>
            <div className="inline-block max-w-full overflow-hidden rounded-2xl border border-border bg-muted">
              <CdnImage
                alt={example.alt}
                className="max-h-56 w-auto max-w-full object-contain md:max-h-80"
                decoding="async"
                fetchPriority="high"
                height={characterSheetProofAssets.sheetHeight}
                loading="eager"
                src={example.src}
                width={characterSheetProofAssets.sheetWidth}
              />
            </div>
            <figcaption className="mt-3 max-w-3xl">
              <p className="font-medium">{example.title}</p>
              <p className="mt-1 text-sm leading-6">{example.structure}</p>
              <p className="mt-1 text-muted-foreground text-sm leading-6">{example.note}</p>
            </figcaption>
          </figure>
        </div>
        <p className="mt-4 max-w-3xl text-muted-foreground text-sm leading-6">{proof.caption}</p>
        <div className="mt-6 max-w-3xl">
          <span className={badgeClass}>{page.primaryKeyword}</span>
          <h1 className="mt-4 max-w-3xl font-serif text-4xl leading-tight tracking-tight md:text-5xl">
            {page.title}
          </h1>
          <p className="mt-4 max-w-2xl text-muted-foreground leading-7">{page.description}</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button asChild className={primaryButtonClass}>
              <a href="#marketing-tool-runner">{copy.marketingToolRunner.generateResult}</a>
            </Button>
            <Button asChild variant="secondary" className={secondaryButtonClass}>
              <a href="#ai-character-sheet-generator-examples">{copy.toolHero.seeExamples}</a>
            </Button>
          </div>
        </div>
      </section>
    );
  }
  const printHeroTestId: Record<string, string> = {
    [futureArtSlug]: "future-art-hero",
    [bigHeadPhotoSlug]: "big-head-hero",
    "photo-to-crayon": "crayon-hero",
    "photo-to-illustration": "illustration-hero",
    "photo-to-oil-painting": "oil-painting-hero",
    "ai-vintage-poster-maker": "vintage-poster-hero",
    "ai-risograph-generator": "risograph-hero",
    "ai-cyanotype-generator": "cyanotype-hero",
    "ai-stipple-generator": "stipple-hero",
    "ai-woodcut-generator": "woodcut-hero",
    "ai-etching-generator": "etching-hero",
    "ai-linocut-generator": "linocut-hero",
    "ai-silkscreen-generator": "silkscreen-hero",
    "ai-product-photography": "product-photography-hero",
    "photo-restoration": "photo-restoration-hero",
    "ai-dreamcore-generator": "dreamcore-hero",
  };
  if (printHeroTestId[page.slug]) {
    const section = getToolPageExampleSection(page.slug, locale);
    const example = section?.examples[0];
    if (!section || !example) throw new Error(`Print hero example is missing: ${page.slug}`);
    return (
      <section
        className="mx-auto grid w-full max-w-352 gap-10 px-4 py-10 md:px-6 md:py-16 lg:grid-cols-[1.08fr_0.92fr] lg:items-center"
        data-testid={printHeroTestId[page.slug]}
      >
        <div className="order-2 border-border border-y py-4 lg:order-1">
          <ImageComparisonSlider
            before={{ src: example.beforeSrc, alt: example.beforeAlt, loading: "eager" }}
            after={{ src: example.afterSrc, alt: example.afterAlt, loading: "eager" }}
            beforeLabel={section.beforeLabel}
            afterLabel={section.afterLabel}
            ariaLabel={`${page.title}: ${section.beforeLabel} to ${section.afterLabel}`}
            aspectRatio={
              example.aspectRatio ??
              (photoArtSlugs.some((slug) => slug === page.slug) ? "3 / 2" : "4 / 3")
            }
            className="border border-border"
          />
          {page.heroMode === "creative-brief" && (
            <div className="mt-3">
              <h2 className="font-medium">{section.title}</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{section.body}</p>
            </div>
          )}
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
              <a href={`#${page.slug}-examples`}>{copy.toolHero.seeExamples}</a>
            </Button>
          </div>
        </div>
      </section>
    );
  }
  if (page.slug === "cut-paper-collage-maker") {
    return <CutPaperCollageHero locale={locale} page={page} />;
  }
  if (page.slug === "ai-watermark-remover") {
    return <WatermarkRemoverHero locale={locale} page={page} />;
  }
  return null;
}

function PortraitFilterHero({ locale, page }: { locale: MarketingLocale; page: ToolPageData }) {
  const copy = componentCopy[locale];
  const section = getToolPageExampleSection(page.slug, locale);
  const example = section?.examples[0];
  if (!section || !example) throw new Error(`Portrait filter example is missing: ${page.slug}`);
  const buttonClass = "h-11 rounded-full border-0 px-5 py-0 font-medium text-sm";
  const primaryButtonClass = `${buttonClass} bg-primary text-primary-foreground hover:bg-black`;
  const secondaryButtonClass = `${buttonClass} bg-black/6 text-foreground hover:bg-black/10`;
  const badgeClass =
    "inline-flex rounded-md border border-border bg-muted px-2.5 py-1 font-bold text-[0.68rem] text-muted-foreground";

  return (
    <section
      className="mx-auto grid w-full max-w-352 gap-10 px-4 py-10 md:px-6 md:py-16 lg:grid-cols-[1.02fr_0.98fr] lg:items-center"
      data-testid={`${page.slug}-hero`}
    >
      <div>
        <span className={badgeClass}>{page.primaryKeyword}</span>
        <h1 className="mt-5 max-w-3xl font-serif text-5xl leading-[0.92] tracking-[-0.055em] md:text-7xl">
          {page.title}
        </h1>
        <p className="mt-6 max-w-2xl text-muted-foreground text-lg leading-8">{page.description}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild className={primaryButtonClass}>
            <a href="#marketing-tool-runner">{copy.marketingToolRunner.generateResult}</a>
          </Button>
          <Button asChild className={secondaryButtonClass} variant="secondary">
            <a href={`#${page.slug}-examples`}>{copy.toolHero.seeExamples}</a>
          </Button>
        </div>
      </div>
      <figure className="overflow-hidden rounded-3xl border border-border bg-muted">
        <CdnImage
          alt={example.afterAlt}
          className="aspect-4/5 w-full object-cover"
          decoding="async"
          fetchPriority="high"
          height={1280}
          loading="eager"
          src={example.afterSrc}
          width={1024}
        />
        <figcaption className="border-border border-t px-4 py-3 text-muted-foreground text-xs leading-5">
          {example.note}
        </figcaption>
      </figure>
    </section>
  );
}

function WatermarkRemoverHero({ locale, page }: { locale: MarketingLocale; page: ToolPageData }) {
  const copy = componentCopy[locale];
  const section = getToolPageExampleSection(page.slug, locale);
  if (section?.examples.length !== 3) {
    throw new Error("Watermark remover examples are missing");
  }
  const buttonClass = "h-11 rounded-full border-0 px-5 py-0 font-medium text-sm";
  const primaryButtonClass = `${buttonClass} bg-primary text-primary-foreground hover:bg-black`;
  const secondaryButtonClass = `${buttonClass} bg-black/6 text-foreground hover:bg-black/10`;
  const badgeClass =
    "inline-flex rounded-md border border-border bg-muted px-2.5 py-1 font-bold text-[0.68rem] text-muted-foreground";

  return (
    <section
      className="mx-auto w-full max-w-352 px-4 py-6 md:px-6 md:py-8"
      data-testid="watermark-remover-hero"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <span className={badgeClass}>{page.primaryKeyword}</span>
          <h1 className="mt-3 max-w-3xl font-serif text-3xl leading-tight tracking-tight md:text-5xl">
            {page.title}
          </h1>
          <p className="mt-3 max-w-2xl text-base text-muted-foreground leading-6 md:text-lg md:leading-7">
            {page.description}
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
          <Button asChild className={primaryButtonClass}>
            <a href="#marketing-tool-runner">{copy.marketingToolRunner.generateResult}</a>
          </Button>
          <Button asChild className={secondaryButtonClass} variant="secondary">
            <a href={`#${page.slug}-examples`}>{copy.toolHero.seeExamples}</a>
          </Button>
        </div>
      </div>
      <div className="mt-6" data-testid="watermark-remover-examples" id={`${page.slug}-examples`}>
        <div className="mb-4 max-w-3xl">
          <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
            {section.eyebrow}
          </p>
          <h2 className="mt-2 font-serif text-2xl leading-tight md:text-3xl">{section.title}</h2>
          <p className="mt-2 text-muted-foreground text-sm leading-6">{section.body}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {section.examples.map((example, index) => (
            <article key={example.beforeSrc}>
              <ImageComparisonSlider
                after={{
                  alt: example.afterAlt,
                  loading: index === 0 ? "eager" : "lazy",
                  src: example.afterSrc,
                }}
                afterLabel={section.afterLabel}
                ariaLabel={`${example.title}: ${section.beforeLabel} to ${section.afterLabel}`}
                aspectRatio="4 / 3"
                before={{
                  alt: example.beforeAlt,
                  fetchPriority: index === 0 ? "high" : "low",
                  loading: "eager",
                  src: example.beforeSrc,
                }}
                beforeLabel={section.beforeLabel}
                className="border border-border"
                testId="watermark-remover-slider"
              />
              <h3 className="mt-3 font-medium">{example.title}</h3>
              <p className="mt-1 text-muted-foreground text-sm leading-6">{example.note}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function CutPaperCollageHero({ locale, page }: { locale: MarketingLocale; page: ToolPageData }) {
  const copy = componentCopy[locale];
  const proofs = getToolPageExampleSection(page.slug, locale)?.examples.slice(0, 4) ?? [];
  if (proofs.length < 4) throw new Error("Cut-paper proof strip is missing");
  const buttonClass = "h-11 rounded-full border-0 px-5 py-0 font-medium text-sm";
  const primaryButtonClass = `${buttonClass} bg-primary text-primary-foreground hover:bg-black`;
  const secondaryButtonClass = `${buttonClass} bg-black/6 text-foreground hover:bg-black/10`;
  const badgeClass =
    "inline-flex rounded-md border border-border bg-muted px-2.5 py-1 font-bold text-[0.68rem] text-muted-foreground";

  return (
    <section
      className="mx-auto flex w-full max-w-352 flex-col px-4 py-6 md:px-6 md:py-8"
      data-testid="cut-paper-hero"
    >
      <div className="order-2 mt-6 flex flex-col gap-5 lg:mt-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <span className={badgeClass}>{page.primaryKeyword}</span>
          <h1 className="mt-3 max-w-3xl font-serif text-3xl leading-[0.95] tracking-tight md:text-5xl">
            {page.title}
          </h1>
          <p className="mt-3 max-w-2xl text-base text-muted-foreground leading-6 md:text-lg md:leading-7">
            {page.description}
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
          <Button asChild className={primaryButtonClass}>
            <a href="#marketing-tool-runner">{copy.marketingToolRunner.fixedStyle.generate}</a>
          </Button>
          <Button asChild className={secondaryButtonClass} variant="secondary">
            <a href={`#${page.slug}-examples`}>{copy.toolHero.seeExamples}</a>
          </Button>
        </div>
      </div>
      <figure className="order-1" data-testid="cut-paper-proof-strip">
        <ul className="flex gap-3 overflow-x-auto md:grid md:grid-cols-4 md:overflow-visible">
          {proofs.map((example, index) => (
            <li className="w-[38%] shrink-0 md:w-auto" key={example.afterSrc}>
              <a className="block" href={`#${page.slug}-examples`}>
                <CdnImage
                  alt={example.afterAlt}
                  className="aspect-4/5 w-full rounded-xl bg-[#f5f0e6] object-contain"
                  decoding="async"
                  fetchPriority={index === 0 ? "high" : "low"}
                  loading="eager"
                  src={example.afterSrc}
                />
                <span className="mt-2 line-clamp-2 text-sm font-medium">{example.title}</span>
              </a>
            </li>
          ))}
        </ul>
      </figure>
    </section>
  );
}
