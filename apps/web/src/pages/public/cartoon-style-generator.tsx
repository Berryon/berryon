import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { ImageComparisonSlider } from "@/components/public/image-comparison-slider";
import { StyleCollectionLink } from "@/components/public/style-collection-link";
import { RelatedTools } from "@/components/public/tool-page-footer";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingToolRunner } from "../../../marketing/components/marketing/MarketingToolRunner";
import {
  type CartoonStylePageDefinition,
  type CartoonStyleSlug,
  getCartoonStylePageBySlug,
  getCartoonStyleToolPageDefinition,
} from "../../../marketing/data/cartoon-style-pages";
import { getInternalToolPrompts } from "../../../marketing/data/internal-tool-prompts";
import { sectionCopy } from "../../../marketing/data/locales/cartoon-pages";
import type { MarketingToolPage } from "../../../marketing/data/schemas";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

const primaryCtaClass =
  "inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm transition-colors hover:bg-black focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const secondaryCtaClass =
  "inline-flex h-11 items-center justify-center rounded-full bg-black/6 px-5 font-medium text-foreground text-sm transition-colors hover:bg-black/10 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const finalCtaClass =
  "inline-flex h-11 items-center justify-center rounded-lg bg-background px-5 font-semibold text-foreground text-sm hover:bg-background/90";

export function getCartoonStyleToolPage(
  definition: CartoonStylePageDefinition,
  locale: MarketingLocale,
): MarketingToolPage {
  return getCartoonStyleToolPageDefinition(definition, locale);
}

export const handle = { indexable: true };

export function createCartoonStyleMeta(slug: CartoonStyleSlug): MetaFunction {
  return (args) => {
    const definition = getCartoonStylePageBySlug(slug);
    if (!definition) return [];
    const copy = definition.copy[getPublicLocale(args.location.pathname)];
    return createPublicPageMeta({
      canonicalPath: definition.route,
      description: copy.seoDescription,
      imagePath: definition.examples[0].afterSrc,
      title: copy.seoTitle,
    })(args);
  };
}

export function CartoonStyleGeneratorPage({ slug }: { slug: CartoonStyleSlug }) {
  const locale = getPublicLocale(useLocation().pathname);
  const definition = getCartoonStylePageBySlug(slug);
  if (!definition) throw new Error(`Unknown cartoon style: ${slug}`);
  const copy = definition.copy[locale];
  const labels = sectionCopy[locale];
  const toolPage = getCartoonStyleToolPage(definition, locale);
  const prompts = getInternalToolPrompts(definition.slug);
  const examples = definition.examples.map((media, index) => ({
    ...media,
    note: copy.examples[index]?.note ?? "",
    title: copy.examples[index]?.title ?? "",
  }));
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: copy.faqs.map(([question, answer]) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <StyleCollectionLink locale={locale} />
        <section className="mx-auto grid w-full max-w-352 gap-10 px-4 py-10 md:px-6 md:py-16 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <span className="inline-flex items-center rounded-md border border-border bg-muted px-2.5 py-1 font-medium text-muted-foreground text-xs">
              {copy.badge}
            </span>
            <h1 className="mt-5 max-w-3xl font-serif text-5xl leading-[0.9] tracking-[-0.055em] md:text-7xl">
              {copy.title}
            </h1>
            <p className="mt-6 max-w-2xl text-muted-foreground text-lg leading-8">{copy.body}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a className={primaryCtaClass} href="#marketing-tool-runner">
                {copy.cta}
              </a>
              <a className={secondaryCtaClass} href={`#${definition.slug}-examples`}>
                {copy.viewExamples}
              </a>
            </div>
            <div className="mt-8 grid border-border border-y text-sm text-muted-foreground sm:grid-cols-3 sm:divide-x sm:divide-border">
              {copy.chips.map((chip) => (
                <span
                  className="border-border border-t p-3 first:border-t-0 sm:border-t-0"
                  key={chip}
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>

          <div className="grid gap-4 border-border border-y py-4 sm:grid-cols-[1fr_0.82fr]">
            <ImageComparisonSlider
              after={{
                alt: `${copy.examples[0].title} ${copy.afterLabel}`,
                loading: "eager",
                src: examples[0].afterSrc,
              }}
              afterLabel={copy.afterLabel}
              ariaLabel={`${copy.beforeLabel} / ${copy.afterLabel}`}
              aspectRatio="4 / 5"
              before={{
                alt: `${copy.examples[0].title} ${copy.beforeLabel}`,
                loading: "eager",
                src: examples[0].beforeSrc,
              }}
              beforeLabel={copy.beforeLabel}
              className="border border-border"
            />
            <div className="grid border-border border-y divide-y divide-border">
              <article className="bg-muted/30 py-4">
                <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                  {labels.rule}
                </p>
                <p className="mt-3 text-sm leading-6">{copy.styleRuleBody}</p>
              </article>
              <article className="py-4">
                <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                  {labels.result}
                </p>
                <p className="mt-3 text-sm leading-6">{copy.resultBody}</p>
              </article>
            </div>
          </div>
        </section>

        <MarketingToolRunner locale={locale} page={toolPage} prompts={prompts} titleLevel="h2" />

        <section
          className="mx-auto w-full max-w-352 px-4 py-14 md:px-6 md:py-20"
          data-testid="cartoon-style-examples"
          id={`${definition.slug}-examples`}
        >
          <div className="mb-8 grid gap-5 md:grid-cols-[0.7fr_1fr] md:items-end">
            <div>
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                {labels.examples}
              </p>
              <h2 className="mt-4 font-serif text-4xl leading-none tracking-[-0.04em] md:text-5xl">
                {copy.examplesTitle}
              </h2>
            </div>
            <p className="text-muted-foreground leading-7">{copy.examplesBody}</p>
          </div>
          <div className="grid border-border border-y divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
            {examples.map((example) => (
              <article className="overflow-hidden py-4 md:px-4" key={example.beforeSrc}>
                <ImageComparisonSlider
                  after={{
                    alt: `${example.title} ${copy.afterLabel}`,
                    loading: "lazy",
                    src: example.afterSrc,
                  }}
                  afterLabel={copy.afterLabel}
                  ariaLabel={`${copy.beforeLabel} / ${copy.afterLabel}`}
                  aspectRatio="4 / 5"
                  before={{
                    alt: `${example.title} ${copy.beforeLabel}`,
                    loading: "lazy",
                    src: example.beforeSrc,
                  }}
                  beforeLabel={copy.beforeLabel}
                  testId="cartoon-style-example-slider"
                />
                <div className="pt-4">
                  <h3 className="font-semibold">{example.title}</h3>
                  <p className="mt-2 text-muted-foreground text-sm leading-6">{example.note}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="border-border border-t py-14 md:py-20">
          <div className="mx-auto grid w-full max-w-352 gap-8 px-4 md:px-6 lg:grid-cols-[0.78fr_1.22fr]">
            <div>
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                {labels.how}
              </p>
              <h2 className="mt-4 font-serif text-4xl leading-none tracking-[-0.04em] md:text-5xl">
                {labels.howTitle}
              </h2>
            </div>
            <div className="grid border-border border-y divide-y divide-border">
              {copy.steps.map(([step, title, body]) => (
                <article className="grid gap-4 py-5 sm:grid-cols-[4rem_1fr]" key={step}>
                  <p className="font-serif text-4xl leading-none tracking-[-0.04em]">{step}</p>
                  <div>
                    <h3 className="font-semibold">{title}</h3>
                    <p className="mt-2 text-muted-foreground text-sm leading-6">{body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-352 px-4 py-14 md:px-6 md:py-20">
          <div className="grid border-border border-y divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
            {copy.faqs.map(([question, answer]) => (
              <article className="p-5" key={question}>
                <h2 className="font-semibold text-lg">{question}</h2>
                <p className="mt-3 text-muted-foreground text-sm leading-6">{answer}</p>
              </article>
            ))}
          </div>
          <div className="mt-10 border-border border-y bg-primary px-6 py-8 text-primary-foreground md:px-8">
            <h2 className="font-serif text-3xl leading-none tracking-[-0.04em] md:text-4xl">
              {copy.finalTitle}
            </h2>
            <p className="mt-4 max-w-2xl text-primary-foreground/75 leading-7">{copy.finalBody}</p>
            <div className="mt-6">
              <a className={finalCtaClass} href="#marketing-tool-runner">
                {copy.cta}
              </a>
            </div>
          </div>
        </section>
        <RelatedTools locale={locale} page={toolPage} />
      </main>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: trusted static FAQ schema data
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replaceAll("<", "\\u003c") }}
      />
      <PublicFooter />
    </div>
  );
}
