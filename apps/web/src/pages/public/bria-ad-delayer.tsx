import { useState } from "react";
import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { applyLayerizeDraft, type LayerizeDraft, updateLayerizeDraft } from "@/lib/layerize-draft";
import {
  createPublicLocaleLinks,
  getLocalizedCanonical,
  getPublicLocale,
} from "@/lib/public-locale";
import { LayerizePreview } from "../../../marketing/components/marketing/LayerizePreview";
import type { LayerizeResultLayer } from "../../../marketing/components/marketing/layerize-tool-types";
import rawExamples from "../../../marketing/data/bria-ad-delayer-examples.json";
import { briaAdDelayerCopy } from "../../../marketing/data/locales/bria-ad-delayer";
import { getLocalizedPath, type MarketingLocale } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createBreadcrumbJsonLd, createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { siteUrl } from "../../../marketing/lib/routes";

const examples = rawExamples as {
  id: string;
  source: string;
  width: number;
  height: number;
  layers: LayerizeResultLayer[];
}[];

const PAGE_PATH = "/bria-ad-delayer";
const TOOL_PATH = "/image-layer-separator?model=bria-ad-delayer#try-layerize";

export const handle = { indexable: true };
export const meta: MetaFunction = ({ location }) => {
  const copy = briaAdDelayerCopy[getPublicLocale(location.pathname)];
  const canonical = getLocalizedCanonical(PAGE_PATH, location.pathname);
  const image = new URL(marketingAssetUrl(examples[0].source), siteUrl("/")).href;
  return [
    { title: copy.seoTitle },
    { name: "description", content: copy.description },
    { property: "og:title", content: copy.seoTitle },
    { property: "og:description", content: copy.description },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "Berryon" },
    { property: "og:url", content: canonical },
    { property: "og:image", content: image },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: image },
    ...createPublicLocaleLinks(PAGE_PATH, location.pathname),
  ];
};

function ExamplePreview({
  example,
  imageLoading,
  locale,
}: {
  example: (typeof examples)[number];
  imageLoading: "eager" | "lazy";
  locale: MarketingLocale;
}) {
  const [draft, setDraft] = useState<LayerizeDraft | null>(null);
  return (
    <LayerizePreview
      hasEdits={Boolean(draft?.layers.length)}
      imageLoading={imageLoading}
      layers={applyLayerizeDraft(example.layers, draft)}
      locale={locale}
      onLayerChange={(patch) => {
        setDraft((current) => updateLayerizeDraft(example.id, current, patch));
      }}
      onReset={() => setDraft(null)}
    />
  );
}

export default function BriaAdDelayerPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = briaAdDelayerCopy[locale];
  const toolHref = getLocalizedPath(TOOL_PATH, locale);
  const jsonLd = [
    createBreadcrumbJsonLd([{ name: "Bria AD Delayer", path: PAGE_PATH }], locale),
    createFaqJsonLd(copy.faqs),
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "Bria AD Delayer in Berryon",
      applicationCategory: "DesignApplication",
      operatingSystem: "Web",
      url: getLocalizedCanonical(PAGE_PATH, pathname),
      description: copy.description,
      citation: [
        "https://fal.ai/models/bria/ad-delayer",
        "https://docs.bria.ai/ad-delayer/v2-endpoints",
      ],
    },
  ];
  return (
    <div className="marketing-light min-h-screen bg-background text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static localized schema data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
          type="application/ld+json"
        />
        <section className="mx-auto grid w-full max-w-352 gap-8 px-4 pt-16 pb-12 md:px-6 md:pt-24 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
          <div>
            <p className="text-[13px] text-muted-foreground">{copy.eyebrow}</p>
            <h1 className="mt-5 max-w-4xl text-balance font-serif text-5xl leading-tight tracking-tight md:text-6xl">
              <span className="mb-3 block text-muted-foreground">Bria AD Delayer</span>
              {copy.title}
            </h1>
          </div>
          <div>
            <p className="max-w-xl text-muted-foreground leading-7">{copy.description}</p>
            <a
              className="mt-7 inline-flex rounded-full bg-primary px-6 py-3 text-primary-foreground"
              href={toolHref}
            >
              {copy.cta}
            </a>
            <p className="mt-4 max-w-xl text-muted-foreground text-sm leading-6">{copy.price}</p>
          </div>
        </section>
        {examples.length > 0 ? (
          <section
            className="mx-auto w-full max-w-352 px-4 py-12 md:px-6 md:py-20"
            id="real-examples"
          >
            <h2 className="font-serif text-3xl md:text-4xl">{copy.examplesTitle}</h2>
            <p className="mt-4 max-w-2xl text-muted-foreground leading-7">{copy.examplesBody}</p>
            <div className="mt-10 grid gap-12">
              {examples.map((example, index) => (
                <article key={example.id} className="border-border border-t pt-6">
                  <div className="grid gap-6 lg:grid-cols-[0.6fr_1.4fr]">
                    <figure>
                      <figcaption className="mb-4 text-muted-foreground text-sm">
                        {copy.exampleNames[example.id] ?? copy.original}
                      </figcaption>
                      <CdnImage
                        className="max-h-120 w-full rounded-xl object-contain"
                        src={example.source}
                        alt={copy.exampleNames[example.id] ?? copy.original}
                        width={example.width}
                        height={example.height}
                        loading={index === 0 ? "eager" : "lazy"}
                      />
                    </figure>
                    <div>
                      <p className="mb-4 text-muted-foreground text-sm">{copy.result}</p>
                      <ExamplePreview
                        example={example}
                        imageLoading={index === 0 ? "eager" : "lazy"}
                        locale={locale}
                      />
                      <p className="mt-4 text-muted-foreground text-sm leading-6">
                        {copy.exampleNotes[example.id]}
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 text-muted-foreground text-xs">{copy.sourceCredit}</p>
                </article>
              ))}
            </div>
          </section>
        ) : null}
        <section className="mx-auto w-full max-w-352 px-4 py-12 md:px-6 md:py-20">
          <h2 className="max-w-3xl font-serif text-3xl md:text-4xl">{copy.outputTitle}</h2>
          <div className="mt-10 grid border-border border-y md:grid-cols-3">
            {copy.outputs.map(([title, body], index) => (
              <article className="border-border py-7 md:px-6 md:not-last:border-r" key={title}>
                <p className="font-serif text-2xl text-muted-foreground">0{index + 1}</p>
                <h3 className="mt-5 font-serif text-2xl">{title}</h3>
                <p className="mt-3 text-muted-foreground text-sm leading-7">{body}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="mx-auto w-full max-w-352 px-4 py-12 md:px-6 md:py-20">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.compareTitle}</h2>
          <p className="mt-4 max-w-2xl text-muted-foreground leading-7">{copy.compareBody}</p>
          <div className="mt-8 grid gap-8 md:grid-cols-2">
            {[
              { title: "Bria AD Delayer", body: copy.briaSummary, href: toolHref },
              {
                title: "Seedream 5.0 Pro Layerize",
                body: copy.seedreamSummary,
                href: getLocalizedPath("/seedream-5-pro-layerize", locale),
              },
            ].map((model) => (
              <article className="border-border border-t py-6" key={model.title}>
                <h3 className="font-serif text-2xl">
                  <a className="underline underline-offset-4" href={model.href}>
                    {model.title} →
                  </a>
                </h3>
                <p className="mt-4 text-muted-foreground text-sm leading-7">{model.body}</p>
              </article>
            ))}
          </div>
          <a
            className="mt-4 inline-flex font-medium text-sm underline underline-offset-4"
            href={getLocalizedPath("/image-layer-separator", locale)}
          >
            {copy.categoryLink} →
          </a>
        </section>
        <section className="border-border border-y">
          <div className="mx-auto grid w-full max-w-352 gap-8 px-4 py-12 md:px-6 md:py-20 lg:grid-cols-[0.7fr_1.3fr]">
            <h2 className="max-w-md font-serif text-3xl md:text-4xl">{copy.limitsTitle}</h2>
            <ul className="grid gap-5 text-muted-foreground leading-7">
              {copy.limits.map((limit) => (
                <li className="border-border border-b pb-5" key={limit}>
                  {limit}
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section className="mx-auto w-full max-w-175 px-4 py-12 md:py-20">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.faqTitle}</h2>
          <div className="mt-8 border-border border-t">
            {copy.faqs.map((faq) => (
              <details className="border-border border-b py-5" key={faq.question}>
                <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-ring">
                  {faq.question}
                </summary>
                <p className="mt-4 text-muted-foreground text-sm leading-7">{faq.answer}</p>
              </details>
            ))}
          </div>
          <p className="mt-8 text-muted-foreground text-sm">{copy.sources}</p>
          <div className="mt-3 flex flex-wrap gap-5 text-sm underline underline-offset-4">
            <a href="https://fal.ai/models/bria/ad-delayer" rel="noreferrer" target="_blank">
              fal.ai · Bria AD Delayer ↗
            </a>
            <a href="https://docs.bria.ai/ad-delayer/v2-endpoints" rel="noreferrer" target="_blank">
              Bria · AD Delayer API ↗
            </a>
          </div>
          <a
            className="mt-10 inline-flex rounded-full bg-primary px-6 py-3 text-primary-foreground"
            href={toolHref}
          >
            {copy.cta}
          </a>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
