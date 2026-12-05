import { SparkleIcon } from "@phosphor-icons/react";
import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { ImageToPromptTool } from "@/components/public/image-to-prompt-tool";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import {
  type ImageToPromptCopy,
  imageToPromptCopy,
  imageToPromptExamples,
} from "../../../marketing/data/image-to-prompt";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { marketingAssets } from "../../../marketing/lib/marketing-assets";
import { createBreadcrumbJsonLd, createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { siteUrl } from "../../../marketing/lib/routes";

const path = "/image-to-prompt";

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = imageToPromptCopy[getPublicLocale(args.location.pathname)];
  return createPublicPageMeta({
    canonicalPath: path,
    description: copy.seoDescription,
    imagePath: imageToPromptExamples[0].source,
    title: copy.seoTitle,
  })(args);
};

const publishedExamples = imageToPromptExamples.filter(
  ({ source, remix }) => marketingAssets[source] && marketingAssets[remix],
);

function ExamplePreview({ copy, compact = false }: { copy: ImageToPromptCopy; compact?: boolean }) {
  const examples = compact ? publishedExamples.slice(0, 1) : publishedExamples;
  const Title = compact ? "p" : "h3";
  if (examples.length === 0) return null;
  return (
    <div className={compact ? "grid gap-4" : "grid gap-8 lg:grid-cols-3"}>
      {examples.map((example) => {
        const item = copy.exampleItems[example.id];
        return (
          <article key={example.id}>
            <div className="grid grid-cols-2 gap-1 overflow-hidden rounded-xl border border-border/75">
              {[
                { src: example.source, alt: item.sourceAlt, label: copy.sourceLabel },
                { src: example.remix, alt: item.remixAlt, label: copy.remixLabel },
              ].map((image) => (
                <figure className="relative overflow-hidden bg-muted" key={image.src}>
                  <CdnImage
                    alt={image.alt}
                    className="h-full w-full object-cover"
                    height={example.height}
                    loading={compact ? "eager" : "lazy"}
                    src={image.src}
                    width={example.width}
                  />
                  <figcaption className="absolute bottom-2 left-2 rounded-full bg-background/90 px-2 py-1 font-medium text-[10px]">
                    {image.label}
                  </figcaption>
                </figure>
              ))}
            </div>
            <Title className="mt-4 font-semibold text-sm">{item.title}</Title>
            <p className="mt-1 text-muted-foreground text-sm leading-6">{item.change}</p>
          </article>
        );
      })}
    </div>
  );
}

export default function ImageToPromptPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = imageToPromptCopy[locale];
  const hasPublishedExample = publishedExamples.length > 0;
  const pageUrl = siteUrl(getLocalizedPath(path, locale));
  const jsonLd = [
    createBreadcrumbJsonLd([{ name: copy.title, path }], locale),
    createFaqJsonLd(copy.faqs),
    {
      "@context": "https://schema.org",
      "@type": "HowTo",
      name: copy.howItWorks,
      mainEntityOfPage: pageUrl,
      step: copy.steps.map((step, index) => ({
        "@type": "HowToStep",
        position: index + 1,
        name: step.title,
        text: step.body,
      })),
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <script
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static localized schema data
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        type="application/ld+json"
      />
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <section className="mx-auto grid w-full max-w-[88rem] gap-10 px-4 py-16 md:px-6 md:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(21rem,0.68fr)] lg:items-end">
          <div>
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.2em]">
              {copy.subtitle}
            </p>
            <h1 className="mt-5 max-w-4xl font-serif text-5xl leading-[0.92] tracking-[-0.045em] md:text-7xl">
              {copy.title}
            </h1>
            <p className="mt-6 max-w-2xl text-muted-foreground leading-7">{copy.description}</p>
          </div>
          <aside className="rounded-2xl border border-border/75 bg-card/40 p-5 md:p-6">
            {hasPublishedExample ? (
              <ExamplePreview compact copy={copy} />
            ) : (
              <div className="grid aspect-[4/3] place-items-center rounded-xl border border-dashed border-border bg-background p-6 text-center text-muted-foreground text-sm">
                {copy.emptyExample}
              </div>
            )}
            <div className="mt-5 flex items-start gap-3">
              <SparkleIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <p className="text-muted-foreground text-sm leading-6">{copy.observedHint}</p>
            </div>
          </aside>
        </section>

        <ImageToPromptTool copy={copy} locale={locale} />

        <section className="mx-auto w-full max-w-[88rem] px-4 pb-20 md:px-6">
          <div className="border-border/75 border-t pt-10">
            <h2 className="max-w-2xl font-serif text-3xl tracking-[-0.035em] md:text-4xl">
              {copy.howItWorks}
            </h2>
            <ol className="mt-7 grid gap-px overflow-hidden rounded-xl border border-border/75 bg-border/75 md:grid-cols-3">
              {copy.steps.map((step, index) => (
                <li className="bg-background p-5" key={step.title}>
                  <span className="text-muted-foreground text-xs">0{index + 1}</span>
                  <h3 className="mt-5 font-semibold">{step.title}</h3>
                  <p className="mt-2 text-muted-foreground text-sm leading-6">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto w-full max-w-[88rem] px-4 pb-24 md:px-6">
          <div className="border-border/75 border-t pt-10">
            <h2 className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.2em]">
              {copy.examples}
            </h2>
            <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
              {copy.examplesHint}
            </p>
            {hasPublishedExample ? (
              <div className="mt-5">
                <ExamplePreview copy={copy} />
              </div>
            ) : null}
          </div>
        </section>

        <section className="mx-auto w-full max-w-[88rem] px-4 pb-24 md:px-6">
          <div className="grid gap-8 border-border/75 border-t pt-10 lg:grid-cols-[0.55fr_1fr]">
            <h2 className="font-serif text-3xl tracking-[-0.035em] md:text-4xl">{copy.faqTitle}</h2>
            <div className="border-border/75 border-t">
              {copy.faqs.map((faq) => (
                <details className="border-border/75 border-b py-5" key={faq.question}>
                  <summary className="cursor-pointer font-medium">{faq.question}</summary>
                  <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
