import { useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { CutoutBackdropToggle } from "@/components/public/cutout-backdrop-toggle";
import {
  type CutoutBackdrop,
  ImageComparisonSlider,
} from "@/components/public/image-comparison-slider";
import type { MarketingToolPage } from "../../../marketing/data";
import { futureArtSlug } from "../../../marketing/data/future-art";
import {
  getToolPageExampleSection,
  getToolPageGallerySection,
} from "../../../marketing/data/tool-page-examples";
import type { MarketingLocale } from "../../../marketing/lib/i18n";
import { marketingAssets } from "../../../marketing/lib/marketing-assets";

export function ToolExampleSections({
  page,
  locale,
  part = "all",
}: {
  locale: MarketingLocale;
  page: MarketingToolPage;
  part?: "all" | "comparisons" | "gallery";
}) {
  const section = part === "gallery" ? null : getToolPageExampleSection(page.slug, locale);
  const gallery = part === "comparisons" ? null : getToolPageGallerySection(page.slug, locale);
  const isBackgroundRemover = page.slug === "ai-background-remover";
  const [cutoutBackdrop, setCutoutBackdrop] = useState<CutoutBackdrop>("checkerboard");
  const isFigureLedGallery = page.slug === "ai-character-sheet-generator";
  const showFullGalleryImage = isFigureLedGallery || page.slug === futureArtSlug;
  const isPoster = page.slug === "retro-geometric-poster-maker";
  const isStackedComparison = isPoster || page.slug === "cut-paper-collage-maker";
  const visibleExamples =
    section?.examples.filter((example) => example.placement !== "review") ?? [];
  const hasMultipleComparisonRows = visibleExamples.length > 3;
  const comparisonColumns =
    visibleExamples.length === 4 ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3";
  const singleRowColumns = visibleExamples.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3";
  const sectionTestId = isBackgroundRemover
    ? "background-remover-examples"
    : "tool-example-sections";
  const sliderTestId = isBackgroundRemover
    ? "background-remover-example-slider"
    : "tool-example-slider";
  const sectionId = isBackgroundRemover ? "background-remover-examples" : `${page.slug}-examples`;

  return (
    <>
      {gallery ? (
        <section
          className={`mx-auto w-full max-w-352 px-4 md:px-6 ${
            isFigureLedGallery ? "py-6 md:py-10" : "py-14 md:py-20"
          }`}
          data-testid="tool-example-gallery"
          id={`${page.slug}-examples`}
        >
          <div className={isFigureLedGallery ? "mb-6 max-w-3xl" : "mb-8 max-w-4xl"}>
            <h2
              className={`font-serif leading-tight tracking-normal ${
                isFigureLedGallery ? "text-3xl md:text-4xl" : "text-4xl leading-none md:text-5xl"
              }`}
            >
              {gallery.title}
            </h2>
            <p className="mt-3 max-w-2xl text-muted-foreground leading-7">{gallery.body}</p>
          </div>

          <div className="grid gap-x-5 gap-y-8 md:grid-cols-2">
            {gallery.examples.map((example, index) => (
              <article key={example.src}>
                <div
                  className={`overflow-hidden rounded-2xl border border-border bg-muted ${page.slug === futureArtSlug ? "" : "aspect-3/2"}`}
                >
                  <CdnImage
                    alt={example.alt}
                    className={`h-full w-full ${showFullGalleryImage ? "object-contain" : "object-cover"}`}
                    decoding="async"
                    height={marketingAssets[example.src]?.height ?? 1024}
                    loading={index < 2 ? "eager" : "lazy"}
                    src={example.src}
                    width={marketingAssets[example.src]?.width ?? 1536}
                  />
                </div>
                <div className="pt-3">
                  <h3 className="font-medium">{example.title}</h3>
                  <p className="mt-1 text-sm">{example.structure}</p>
                  {example.note && (
                    <p className="mt-1 max-w-2xl text-muted-foreground text-sm leading-6">
                      {example.note}
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {section ? (
        <section
          className={
            isBackgroundRemover
              ? "mx-auto w-full max-w-352 px-4 pt-2 pb-12 md:px-6 md:pb-16"
              : "mx-auto w-full max-w-352 px-4 py-14 md:px-6 md:py-20"
          }
          data-testid={sectionTestId}
          id={sectionId}
        >
          {isBackgroundRemover ? (
            <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                  {section.eyebrow}
                </p>
                <h2 className="mt-2 max-w-3xl font-serif text-3xl leading-tight md:text-4xl">
                  {section.title}
                </h2>
                <p className="mt-2 max-w-2xl text-muted-foreground text-sm leading-6">
                  {section.body}
                </p>
              </div>
              {section.backdropCheckerboard && section.backdropDark && section.backdropLabel ? (
                <CutoutBackdropToggle
                  checkerLabel={section.backdropCheckerboard}
                  darkLabel={section.backdropDark}
                  label={section.backdropLabel}
                  onChange={setCutoutBackdrop}
                  value={cutoutBackdrop}
                />
              ) : null}
            </div>
          ) : (
            <div className="mb-8 grid gap-5 md:grid-cols-[0.72fr_1fr] md:items-end">
              <div>
                {section.eyebrow && (
                  <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                    {section.eyebrow}
                  </p>
                )}
                <h2 className="mt-4 max-w-3xl font-serif text-4xl leading-none tracking-normal md:text-5xl">
                  {section.title}
                </h2>
              </div>
              <p className="max-w-2xl text-muted-foreground leading-7 md:justify-self-end">
                {section.body}
              </p>
            </div>
          )}

          {isStackedComparison ? (
            <div
              className={
                isPoster ? "grid gap-8 lg:grid-cols-2" : "grid gap-6 md:grid-cols-2 lg:grid-cols-3"
              }
            >
              {section.examples.map((example, index) => (
                <article
                  className={
                    isPoster
                      ? "grid grid-cols-[0.7fr_1fr] items-start gap-x-4 border-border border-t pt-3"
                      : "overflow-hidden rounded-3xl border border-border bg-background"
                  }
                  key={example.beforeSrc}
                >
                  <figure>
                    <figcaption className="border-border border-b px-4 py-3 font-bold text-[0.65rem] text-muted-foreground tracking-[0.16em]">
                      {section.beforeLabel}
                    </figcaption>
                    <CdnImage
                      alt={example.beforeAlt}
                      className={
                        isPoster
                          ? "mt-2 h-auto w-full object-contain"
                          : "aspect-4/5 w-full bg-[#e7e3da] object-contain"
                      }
                      loading={index === 0 ? "eager" : "lazy"}
                      src={example.beforeSrc}
                    />
                  </figure>
                  <figure className={isPoster ? "" : "border-border border-t"}>
                    <figcaption className="border-border border-b px-4 py-3 font-bold text-[0.65rem] text-muted-foreground tracking-[0.16em]">
                      {section.afterLabel}
                    </figcaption>
                    <CdnImage
                      alt={example.afterAlt}
                      className={
                        isPoster
                          ? "mt-2 aspect-3/4 w-full object-contain"
                          : "aspect-4/5 w-full bg-[#f5f0e6] object-contain"
                      }
                      loading={index === 0 ? "eager" : "lazy"}
                      src={example.afterSrc}
                    />
                  </figure>
                  <div
                    className={
                      isPoster
                        ? "col-span-2 border-border border-b py-4"
                        : "border-border border-t p-5"
                    }
                  >
                    <h3 className="font-semibold">{example.title}</h3>
                    <p className="mt-2 text-muted-foreground text-sm leading-6">{example.note}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div
              className={
                hasMultipleComparisonRows
                  ? `grid items-start gap-6 ${comparisonColumns}`
                  : `grid border-border border-y divide-y divide-border md:divide-x md:divide-y-0 ${singleRowColumns}`
              }
            >
              {visibleExamples.map((example, index) => (
                <article
                  className={
                    hasMultipleComparisonRows
                      ? "overflow-hidden rounded-2xl border border-border p-4"
                      : "overflow-hidden py-4 md:px-4"
                  }
                  key={example.beforeSrc}
                >
                  <ImageComparisonSlider
                    after={{
                      alt: example.afterAlt,
                      loading: index === 0 ? "eager" : "lazy",
                      src: example.afterSrc,
                    }}
                    afterBackdrop={isBackgroundRemover ? cutoutBackdrop : undefined}
                    afterLabel={section.afterLabel}
                    ariaLabel={`Compare before and after: ${example.title}`}
                    aspectRatio={example.aspectRatio ?? "4 / 3"}
                    beforeLabel={section.beforeLabel}
                    before={{
                      alt: example.beforeAlt,
                      loading: index === 0 ? "eager" : "lazy",
                      src: example.beforeSrc,
                    }}
                    className="border border-border"
                    testId={sliderTestId}
                  />
                  <div className="pt-4">
                    <h3 className="font-semibold">{example.title}</h3>
                    <p className="mt-2 text-muted-foreground text-sm leading-6">{example.note}</p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </>
  );
}
