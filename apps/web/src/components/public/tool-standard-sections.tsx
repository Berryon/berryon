import { useState } from "react";
import { CutoutBackdropToggle } from "@/components/public/cutout-backdrop-toggle";
import {
  type CutoutBackdrop,
  ImageComparisonSlider,
} from "@/components/public/image-comparison-slider";
import type { MarketingToolPage } from "../../../marketing/data";
import { getToolPageStandardSections } from "../../../marketing/data";
import { toolPageSectionsCopy } from "../../../marketing/data/locales/tool-page-sections";
import { getToolPageExampleSection } from "../../../marketing/data/tool-page-examples";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

export function ToolStandardSections({
  folded = false,
  omitUseCases = false,
  page,
  locale,
}: {
  folded?: boolean;
  locale: MarketingLocale;
  omitUseCases?: boolean;
  page: MarketingToolPage;
}) {
  const sections = getToolPageStandardSections(page.slug, locale);
  const copy = toolPageSectionsCopy[locale];
  const exampleSection = getToolPageExampleSection(page.slug, locale);
  const reviewExample = exampleSection?.examples.find((example) => example.placement === "review");
  const [edgeBackdrop, setEdgeBackdrop] = useState<CutoutBackdrop>("checkerboard");
  const limitItems = (
    <div className="grid border-border/75 border-t md:grid-cols-3">
      {sections.limits.map((item) => (
        <article
          className="border-border/75 border-b py-5 md:px-5 md:not-last:border-r"
          key={item.title}
        >
          <h3 className="font-medium text-sm leading-6">{item.title}</h3>
          <p className="mt-3 text-muted-foreground text-sm leading-6">{item.body}</p>
        </article>
      ))}
    </div>
  );

  if (folded) {
    return (
      <>
        {sections.useCases.length && !omitUseCases ? (
          <FoldedStandardSection
            eyebrow={copy.useCases}
            id="examples"
            items={sections.useCases}
            testId="tool-standard-sections"
            title={copy.useCasesTitle}
          />
        ) : null}
        <FoldedStandardSection
          eyebrow={copy.steps}
          items={sections.steps}
          numbered
          title={copy.stepsTitle}
        />
        {sections.limits.length ? (
          <FoldedStandardSection
            eyebrow={copy.limits}
            items={sections.limits}
            testId="tool-result-boundaries"
            title={copy.limitsTitle}
          />
        ) : null}
      </>
    );
  }

  return (
    <>
      {sections.useCases.length && !omitUseCases ? (
        <section className="py-16" data-testid="tool-standard-sections" id="examples">
          <div className="mx-auto grid w-full max-w-352 gap-8 px-4 md:px-6 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <span className="inline-flex items-center rounded-md border border-border bg-muted px-2.5 py-1 font-medium text-muted-foreground text-xs">
                {copy.useCases}
              </span>
              <h2 className="mt-5 font-serif text-4xl leading-none tracking-normal md:text-5xl">
                {copy.useCasesTitle}
              </h2>
            </div>
            <div className="grid border-border/75 border-t md:grid-cols-3">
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
          </div>
        </section>
      ) : null}

      <section className="mx-auto grid w-full max-w-352 gap-8 px-4 py-16 md:px-6 lg:grid-cols-[0.7fr_1.3fr]">
        <div>
          <span className="inline-flex items-center rounded-md border border-border bg-muted px-2.5 py-1 font-medium text-muted-foreground text-xs">
            {copy.steps}
          </span>
          <h2 className="mt-5 font-serif text-4xl leading-none tracking-normal md:text-5xl">
            {copy.stepsTitle}
          </h2>
        </div>
        <div className="grid border-border/75 border-t md:grid-cols-3">
          {sections.steps.map((item, index) => (
            <article
              className="border-border/75 border-b py-6 md:px-5 md:not-last:border-r"
              key={item.title}
            >
              <p className="font-serif text-3xl leading-none text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </p>
              <h3 className="mt-5 font-medium leading-6">{item.title}</h3>
              <p className="mt-3 text-muted-foreground text-sm leading-6">{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      {sections.limits.length ? (
        <section className="py-16" data-testid="tool-result-boundaries">
          <div className="mx-auto grid w-full max-w-352 gap-8 px-4 md:px-6 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <span className="inline-flex items-center rounded-md border border-border bg-muted px-2.5 py-1 font-medium text-muted-foreground text-xs">
                {copy.limits}
              </span>
              <h2 className="mt-5 font-serif text-4xl leading-none tracking-normal md:text-5xl">
                {copy.limitsTitle}
              </h2>
            </div>
            {reviewExample && exampleSection ? (
              <div>
                <article className="mb-6 max-w-2xl" data-testid="background-remover-edge-case">
                  {exampleSection.backdropCheckerboard &&
                  exampleSection.backdropDark &&
                  exampleSection.backdropLabel ? (
                    <div className="mb-3 flex justify-end">
                      <CutoutBackdropToggle
                        checkerLabel={exampleSection.backdropCheckerboard}
                        darkLabel={exampleSection.backdropDark}
                        label={exampleSection.backdropLabel}
                        onChange={setEdgeBackdrop}
                        value={edgeBackdrop}
                      />
                    </div>
                  ) : null}
                  <ImageComparisonSlider
                    after={{ alt: reviewExample.afterAlt, src: reviewExample.afterSrc }}
                    afterBackdrop={edgeBackdrop}
                    afterLabel={exampleSection.afterLabel}
                    ariaLabel={`Compare before and after: ${reviewExample.title}`}
                    aspectRatio="4 / 3"
                    before={{ alt: reviewExample.beforeAlt, src: reviewExample.beforeSrc }}
                    beforeLabel={exampleSection.beforeLabel}
                    className="border border-border"
                    testId="background-remover-edge-slider"
                  />
                  <h3 className="mt-3 font-semibold">{reviewExample.title}</h3>
                  <p className="mt-1 text-muted-foreground text-sm leading-6">
                    {reviewExample.note}
                  </p>
                </article>
                {limitItems}
              </div>
            ) : (
              limitItems
            )}
          </div>
        </section>
      ) : null}
    </>
  );
}

function FoldedStandardSection({
  eyebrow,
  id,
  items,
  numbered = false,
  testId,
  title,
}: {
  eyebrow: string;
  id?: string;
  items: Array<{ body: string; title: string }>;
  numbered?: boolean;
  testId?: string;
  title: string;
}) {
  return (
    <section className="border-border/75 border-t" data-testid={testId} id={id}>
      <details className="group mx-auto w-full max-w-352 px-4 md:px-6">
        <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/35 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="font-medium text-muted-foreground text-xs">{eyebrow}</span>
            <h2 className="mt-1 font-serif text-2xl leading-tight md:text-3xl">{title}</h2>
          </span>
          <span
            aria-hidden="true"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground transition group-open:rotate-45 group-open:bg-primary group-open:text-primary-foreground"
          >
            +
          </span>
        </summary>
        <div className="grid border-border/75 border-t pb-6 md:grid-cols-3">
          {items.map((item, index) => (
            <article
              className="border-border/75 border-b py-5 md:px-5 md:not-last:border-r"
              key={item.title}
            >
              {numbered ? (
                <p className="font-serif text-2xl leading-none text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </p>
              ) : null}
              <h3 className="font-medium text-sm leading-6">{item.title}</h3>
              <p className="mt-2 text-muted-foreground text-sm leading-6">{item.body}</p>
            </article>
          ))}
        </div>
      </details>
    </section>
  );
}
