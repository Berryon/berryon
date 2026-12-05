import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { MarketingVideoGenerator } from "../../../marketing/components/marketing/MarketingVideoGenerator";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";

export type DanceTrendExample = {
  id: string;
  src: string;
  poster: string;
  width: number;
  height: number;
};

export type DanceTrendPageConfig = {
  canonical: string;
  slug: string;
  testId: string;
  copy: {
    title: string;
    description: string;
    h1: string;
    eyebrow: string;
    lede: string;
    facts: string;
    primaryCta: string;
    secondaryCta: string;
    heroAlt: string;
    heroCaption: string;
    previewAlt: string;
    generatorNote: string;
    stepsTitle: string;
    steps: readonly { title: string; body: string }[];
    examplesTitle: string;
    examplesNote: string;
    captions: Record<string, string>;
    publishingTitle: string;
    publishing: readonly { title: string; body: string }[];
    faqTitle: string;
    faqs: readonly (readonly [string, string])[];
    relatedTitle: string;
    related: readonly (readonly [string, string])[];
  };
  hero: { src: string; poster: string; width: number; height: number };
  examples: readonly DanceTrendExample[];
  generator: {
    prompt: string;
    presets: readonly { id: string; title: string; prompt: string }[];
    privateAvatar: {
      max: 1 | 2;
      required: boolean;
      title: string;
      body: string;
      photosModeLabel: string;
      presetsModeLabel: string;
      consentLabel: string;
      photosNote: string;
      reviewingLabel: string;
      reviewingNote: string;
      refusedMessage: string;
      timeoutMessage: string;
      providerErrorMessage: string;
    };
    title: string;
  };
};

/**
 * Shared layout for the two-photo trend-video pages (angry dance today, general dance next).
 * Each route owns its copy, presets, and proof assets; the generator stack stays in one place.
 */
export function DanceTrendPage({ config }: { config: DanceTrendPageConfig }) {
  const { copy, generator } = config;
  const faqJsonLd = createFaqJsonLd(copy.faqs.map(([question, answer]) => ({ question, answer })));
  const appJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: copy.h1,
    description: copy.description,
    url: config.canonical,
    applicationCategory: "DesignApplication",
    operatingSystem: "Web",
    potentialAction: {
      "@type": "CreateAction",
      target: { "@type": "EntryPoint", urlTemplate: `${config.canonical}#model-generator` },
    },
  };

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale="en" />
      <main
        className="mx-auto max-w-[80rem] px-5 pt-6 pb-12 md:px-8 md:pt-8"
        data-testid={config.testId}
        id="main-content"
        tabIndex={-1}
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(appJsonLd).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />

        <section
          className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-center lg:gap-12"
          data-testid={`${config.testId}-hero`}
        >
          <div className="min-w-0">
            <p className="font-bold text-muted-foreground text-xs tracking-[0.16em]">
              {copy.eyebrow}
            </p>
            <h1 className="mt-3 max-w-4xl font-serif text-4xl font-semibold leading-[1.02] tracking-[-0.04em] md:text-5xl">
              {copy.h1}
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-muted-foreground leading-7">{copy.lede}</p>
            <p className="mt-3 text-muted-foreground text-sm">{copy.facts}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
                href="#model-generator"
              >
                {copy.primaryCta}
              </a>
              <a
                className="inline-flex h-11 items-center justify-center rounded-full border border-border px-5 text-sm"
                href="#examples"
              >
                {copy.secondaryCta}
              </a>
            </div>
          </div>
          <figure className="min-w-0 justify-self-start lg:justify-self-end">
            <CdnImage
              alt={copy.heroAlt}
              className="aspect-[9/16] w-full max-w-[21rem] rounded-2xl border border-border object-cover"
              height={config.hero.height}
              src={config.hero.poster}
              width={config.hero.width}
            />
            <figcaption className="mt-3 max-w-[21rem] text-muted-foreground text-sm leading-6">
              {copy.heroCaption}
            </figcaption>
          </figure>
        </section>

        <MarketingVideoGenerator
          className="mt-12 scroll-mt-28"
          generateAudio={false}
          initialAspectRatio="9:16"
          initialDuration={4}
          initialPrompt={generator.prompt}
          initialResolution="480p"
          locale="en"
          modelIds={["seedance-2.0"]}
          preview={{
            alt: copy.previewAlt,
            poster: config.hero.poster,
            src: config.hero.src,
          }}
          promptPresets={generator.presets}
          privateAvatar={generator.privateAvatar}
          slug={config.slug}
          title={generator.title}
        />
        <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
          {copy.generatorNote}
        </p>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid={`${config.testId}-steps`}
          id="how-it-works"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.stepsTitle}</h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {copy.steps.map((step, index) => (
              <li key={step.title}>
                <p className="font-serif text-3xl text-muted-foreground">{index + 1}</p>
                <h3 className="mt-2 font-semibold">{step.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid={`${config.testId}-examples`}
          id="examples"
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <h2 className="font-serif text-3xl md:text-4xl">{copy.examplesTitle}</h2>
            <p className="max-w-xl text-muted-foreground text-sm">{copy.examplesNote}</p>
          </div>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:max-w-3xl">
            {config.examples.map((example) => (
              <figure className="min-w-0" key={example.id}>
                <video
                  aria-label={copy.captions[example.id]}
                  className="aspect-[9/16] h-auto w-full rounded-2xl border border-border bg-black object-cover"
                  controls
                  height={example.height}
                  {...{ loading: "lazy" }}
                  muted
                  playsInline
                  poster={marketingAssetUrl(example.poster)}
                  preload="none"
                  src={marketingAssetUrl(example.src)}
                  width={example.width}
                />
                <figcaption className="mt-3 text-sm leading-6">
                  <p className="font-medium">{copy.captions[example.id]}</p>
                  <p className="mt-1 text-muted-foreground">Seedance 2.0 · 4s · 9:16 · silent</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section
          className="mt-16 border-border border-t pt-10"
          data-testid={`${config.testId}-publishing`}
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.publishingTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {copy.publishing.map((tip) => (
              <article key={tip.title}>
                <h3 className="font-semibold">{tip.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{tip.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16 border-border border-t pt-10" id="faq">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.faqTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {copy.faqs.map(([question, answer]) => (
              <article key={question}>
                <h3 className="font-semibold">{question}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="mt-16 border-border border-t pt-8"
          data-testid={`${config.testId}-related`}
        >
          <h2 className="font-serif text-2xl">{copy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {copy.related.map(([label, href]) => (
              <a href={href} key={href}>
                {label}
              </a>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
