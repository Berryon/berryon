import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { ImageComparisonSlider } from "@/components/public/image-comparison-slider";
import { StyleCollectionLink } from "@/components/public/style-collection-link";
import { RelatedTools } from "@/components/public/tool-page-footer";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingToolRunner } from "../../../marketing/components/marketing/MarketingToolRunner";
import type { MarketingPrompt, MarketingToolPage } from "../../../marketing/data";
import { uglyStylePageCopy } from "../../../marketing/data/locales/ugly-style";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

const canonicalPath = "/clumsy-scribble-generator";
const clumsyScribblePrompt =
  "Redraw the uploaded image in the most clumsy, scribbly, and utterly pathetic way possible. Use a white background, and make it look like it was drawn in an old computer painting program with a mouse. It should be vaguely similar but also not really, kind of matching but also off in a confusing, awkward way, with that low-quality pixel-by-pixel feel that really emphasizes how ridiculously bad it is. Actually, you know what, whatever, just draw it however you want.";

const exampleMedia = [
  {
    beforeSrc: "/ugly-style/source-couple.webp",
    beforeAlt: "A wedding couple in formal dress before scribble conversion",
    afterSrc: "/ugly-style/ugly-doodle-couple.webp",
    afterAlt: "Wedding couple redrawn as a clumsy MS Paint scribble",
  },
  {
    beforeSrc: "/ugly-style/source-objects.webp",
    beforeAlt: "Source image of a red sneaker and camera before ugly style redraw",
    afterSrc: "/ugly-style/ugly-doodle-objects.webp",
    afterAlt: "Clumsy Scribble image of a sneaker and camera redrawn as a bad mouse doodle",
  },
  {
    beforeSrc: "/ugly-style/source-plant.webp",
    beforeAlt: "Source image of a potted houseplant before ugly style redraw",
    afterSrc: "/ugly-style/ugly-doodle-plant.webp",
    afterAlt: "Clumsy Scribble image of a houseplant redrawn with jagged pixel-like strokes",
  },
] as const;

const primaryCtaClass =
  "inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm transition-colors hover:bg-black focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const secondaryCtaClass =
  "inline-flex h-11 items-center justify-center rounded-full bg-black/6 px-5 font-medium text-foreground text-sm transition-colors hover:bg-black/10 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const finalCtaClass =
  "inline-flex h-11 items-center justify-center rounded-lg bg-background px-5 font-semibold text-foreground text-sm hover:bg-background/90";

export function getClumsyScribbleToolPage(locale: MarketingLocale): MarketingToolPage {
  const copy = uglyStylePageCopy[locale];

  return {
    slug: "clumsy-scribble-generator",
    route: canonicalPath,
    title: copy.runnerTitle,
    description: copy.runnerBody,
    heroMode: "reference-redraw",
    primaryKeyword: copy.primaryKeyword,
    requiresReferenceImage: true,
    relatedTools: ["ai-background-remover", "ai-image-upscaler", "photo-to-comic"],
    promptPresetIds: ["clumsy-scribble-ms-paint-redraw"],
    faqs: copy.faqs.map(([question, answer]) => ({ question, answer })),
    seo: {
      title: copy.seoTitle,
      description: copy.seoDescription,
      canonicalPath,
    },
  };
}

export function getClumsyScribblePrompts(locale: MarketingLocale): MarketingPrompt[] {
  const copy = uglyStylePageCopy[locale];

  return [
    {
      slug: "clumsy-scribble-ms-paint-redraw",
      title: copy.promptTitle,
      description: copy.promptDescription,
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/ugly-style/ugly-doodle-couple.webp",
      aspectRatio: "1 / 1",
      prompt: clumsyScribblePrompt,
      suggestedParams: { aspectRatio: "1:1", outputs: 1 },
      featured: true,
    },
  ];
}

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = uglyStylePageCopy[getPublicLocale(args.location.pathname)];
  const socialDescription = "seoSocialDescription" in copy ? copy.seoSocialDescription : undefined;
  return createPublicPageMeta({
    canonicalPath,
    description: copy.seoDescription,
    imagePath: "/ugly-style/ugly-doodle-couple.webp",
    socialDescription,
    title: copy.seoTitle,
  })(args);
};

export default function ClumsyScribbleGeneratorPage() {
  const locale = getPublicLocale(useLocation().pathname);
  const copy = uglyStylePageCopy[locale];
  const toolPage = getClumsyScribbleToolPage(locale);
  const prompts = getClumsyScribblePrompts(locale);
  const examples = exampleMedia.map((media, index) => ({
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
        <section className="mx-auto grid w-full max-w-352 items-center gap-8 px-4 py-8 md:px-6 md:py-12 lg:grid-cols-[1.12fr_0.88fr]">
          <ClumsyScribbleProofStrip
            afterLabel={copy.afterLabel}
            beforeLabel={copy.beforeLabel}
            examples={examples}
          />
          <div>
            <span className="inline-flex items-center rounded-md border border-border bg-muted px-2.5 py-1 font-medium text-muted-foreground text-xs">
              {copy.badge}
            </span>
            <h1 className="mt-3 max-w-xl font-serif text-4xl leading-[0.95] tracking-[-0.04em] md:text-5xl">
              {copy.title}
            </h1>
            <p className="mt-4 max-w-xl text-muted-foreground text-base leading-7 md:text-lg">
              {copy.body}
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <a className={primaryCtaClass} href="#marketing-tool-runner">
                {copy.tryPrompt}
              </a>
              <a className={secondaryCtaClass} href="#clumsy-scribble-examples">
                {copy.viewExamples}
              </a>
            </div>
            <div className="mt-6 grid border-border border-y text-sm text-muted-foreground sm:grid-cols-3 sm:divide-x sm:divide-border">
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
        </section>

        <MarketingToolRunner locale={locale} page={toolPage} prompts={prompts} titleLevel="h2" />

        <section
          className="mx-auto w-full max-w-352 px-4 py-14 md:px-6 md:py-20"
          data-testid="clumsy-scribble-examples"
          id="clumsy-scribble-examples"
        >
          <div className="mb-8 grid gap-5 md:grid-cols-[0.7fr_1fr] md:items-end">
            <div>
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                {copy.examplesEyebrow}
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
                  after={{ alt: example.afterAlt, loading: "lazy", src: example.afterSrc }}
                  afterLabel={copy.afterLabel}
                  ariaLabel="Compare original and ugly style result"
                  aspectRatio="4 / 3"
                  before={{ alt: example.beforeAlt, loading: "lazy", src: example.beforeSrc }}
                  beforeLabel={copy.beforeLabel}
                  testId="clumsy-scribble-example-slider"
                />
                <div className="pt-4">
                  <h3 className="font-semibold">{example.title}</h3>
                  <p className="mt-2 text-muted-foreground text-sm leading-6">{example.note}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto w-full max-w-352 px-4 md:px-6">
          <div className="grid border-border border-y md:grid-cols-2 md:divide-x md:divide-border">
            <article className="py-5 md:pr-6">
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                {copy.styleRule}
              </p>
              <p className="mt-3 text-sm leading-6">{copy.styleRuleBody}</p>
            </article>
            <article className="border-border border-t py-5 md:border-t-0 md:pl-6">
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                {copy.result}
              </p>
              <p className="mt-3 text-sm leading-6">{copy.resultBody}</p>
            </article>
          </div>
        </section>

        <section className="border-border border-t py-14 md:py-20">
          <div className="mx-auto grid w-full max-w-352 gap-8 px-4 md:px-6 lg:grid-cols-[0.78fr_1.22fr]">
            <div>
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                {copy.howEyebrow}
              </p>
              <h2 className="mt-4 font-serif text-4xl leading-none tracking-[-0.04em] md:text-5xl">
                {copy.howTitle}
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
                {copy.tryPrompt}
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

function ClumsyScribbleProofStrip({
  afterLabel,
  beforeLabel,
  examples,
}: {
  afterLabel: string;
  beforeLabel: string;
  examples: ReadonlyArray<{
    afterAlt: string;
    afterSrc: string;
    beforeAlt: string;
    beforeSrc: string;
    title: string;
  }>;
}) {
  const lead = examples[0];
  if (!lead) throw new Error("Clumsy scribble proof is missing the wedding couple pair");

  return (
    <figure
      className="grid min-w-0 items-start gap-3 md:grid-cols-[1.35fr_0.72fr]"
      data-testid="clumsy-scribble-proof-strip"
    >
      <div className="min-w-0">
        <ImageComparisonSlider
          after={{
            alt: lead.afterAlt,
            fetchPriority: "high",
            loading: "eager",
            src: lead.afterSrc,
          }}
          afterLabel={afterLabel}
          ariaLabel="Compare the wedding couple photo with the clumsy MS Paint scribble"
          aspectRatio="4 / 3"
          before={{
            alt: lead.beforeAlt,
            fetchPriority: "high",
            loading: "eager",
            src: lead.beforeSrc,
          }}
          beforeLabel={beforeLabel}
          className="border border-border"
        />
        <p className="mt-2 text-sm font-medium">{lead.title}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-1">
        {examples.slice(1).map((example) => (
          <a className="block min-w-0" href="#clumsy-scribble-examples" key={example.beforeSrc}>
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border">
              {(
                [
                  ["before", example.beforeSrc, example.beforeAlt, beforeLabel],
                  ["after", example.afterSrc, example.afterAlt, afterLabel],
                ] as const
              ).map(([id, src, alt, label]) => (
                <span className="relative block min-w-0 bg-card" key={id}>
                  <CdnImage
                    alt={alt}
                    className="aspect-4/3 w-full object-contain"
                    loading="eager"
                    src={src}
                  />
                  <span className="absolute inset-x-0 bottom-0 bg-background/80 px-2 py-1 font-bold text-[0.68rem] text-muted-foreground">
                    {label}
                  </span>
                </span>
              ))}
            </div>
            <span className="mt-2 block text-sm font-medium">{example.title}</span>
          </a>
        ))}
      </div>
    </figure>
  );
}
