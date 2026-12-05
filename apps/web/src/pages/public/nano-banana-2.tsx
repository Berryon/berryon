import type { AIModel } from "@repo/shared";
import { IMAGE_MODEL_REGISTRY } from "@repo/shared";
import { type MetaFunction, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { RelatedTools } from "@/components/public/tool-page-footer";
import { Button } from "@/components/ui/button";
import { generateMarketingToolImage } from "@/lib/marketing-tool-client";
import {
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingStyleTryout } from "../../../marketing/components/marketing/MarketingStyleTryout";
import { modelGeneratorCopy } from "../../../marketing/components/marketing/marketing-model-generator-copy";
import { getMarketingModelName } from "../../../marketing/components/marketing/marketing-model-routing";
import { getLocalizedModelPages } from "../../../marketing/data";
import { commonCopy } from "../../../marketing/data/locales/common";
import { nanoBanana2PageCopy } from "../../../marketing/data/locales/nano-banana-2-page";
import {
  type NanoBanana2ShowcaseId,
  nanoBanana2Assets,
  nanoBanana2CompareSibling,
  nanoBanana2Still,
} from "../../../marketing/data/nano-banana-2-assets";
import {
  getNanoBanana2TryoutStarter,
  nanoBanana2TryoutStyles,
} from "../../../marketing/data/nano-banana-2-tryout-styles";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createBreadcrumbJsonLd, type JsonLd } from "../../../marketing/lib/page-meta";

const model = IMAGE_MODEL_REGISTRY["nano-banana-2"];
const evidenceSectionIds = ["products", "banners", "strips"] as const;

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const locale = getPublicLocale(args.location.pathname);
  const page = getLocalizedModelPages(locale).find(
    (candidate) => candidate.slug === "nano-banana-2",
  );
  if (!page) return [];
  return createPublicPageMeta({
    canonicalPath: page.route,
    description: page.seo.description,
    imagePath: nanoBanana2Still.src,
    title: page.seo.title,
  })(args);
};

export default function NanoBanana2Page() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const page = getLocalizedModelPages(locale).find(
    (candidate) => candidate.slug === "nano-banana-2",
  );
  if (!page) return null;

  const editorial = nanoBanana2PageCopy[locale];
  const pageUrl = getLocalizedCanonical(page.route, pathname);
  const marketingModelName = getMarketingModelName(page.modelId);
  const jsonLd: JsonLd[] = [
    createBreadcrumbJsonLd([{ name: page.title, path: page.route }], locale),
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      "@id": `${pageUrl}#model`,
      name: marketingModelName,
      description: page.description,
      url: pageUrl,
      applicationCategory: "DesignApplication",
      operatingSystem: "Web",
      featureList: [
        ...page.bestFor,
        "One image per request",
        "Registered aspect ratios including 1:4, 4:1, 1:8, and 8:1",
      ],
      screenshot: Object.values(nanoBanana2Assets).map((asset) => ({
        "@type": "ImageObject",
        contentUrl: marketingAssetUrl(asset.src),
        name: editorial.items[asset.id].title,
        caption: editorial.items[asset.id].alt,
        encodingFormat: "image/webp",
        width: asset.width,
        height: asset.height,
      })),
      sameAs: page.referenceLinks.map((reference) => reference.href),
      citation: page.referenceLinks.map((reference) => ({
        "@type": "CreativeWork",
        name: reference.title,
        url: reference.href,
      })),
      potentialAction: {
        "@type": "CreateAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${pageUrl}#model-generator`,
        },
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      "@id": `${pageUrl}#model-overview`,
      headline: editorial.overviewTitle,
      description: editorial.overviewBody,
      url: pageUrl,
      about: {
        "@type": "SoftwareApplication",
        name: marketingModelName,
      },
      citation: editorial.sources.map((source) => source.href),
    },
  ];

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1} data-pilot-page="model">
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static schema data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replaceAll("<", "\\u003c"),
          }}
          type="application/ld+json"
        />

        <section className="mx-auto max-w-6xl px-4 pb-12 pt-12 md:px-6 md:pt-16">
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
            <div>
              <p className="text-sm text-muted-foreground">{editorial.eyebrow}</p>
              <h1 className="mt-5 text-balance font-serif text-4xl leading-tight md:text-5xl lg:text-6xl">
                <span className="block whitespace-nowrap">{editorial.productName}</span>
                <span className="mt-3 block text-balance text-3xl leading-tight md:text-4xl">
                  {page.title}
                </span>
              </h1>
              <p className="mt-6 text-pretty text-lg leading-8 text-muted-foreground">
                {page.description}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild>
                  <a href="#model-generator">{editorial.tryTitle}</a>
                </Button>
                <Button asChild variant="secondary">
                  <a href="/app">{commonCopy[locale].nav.openCanvas}</a>
                </Button>
              </div>
            </div>
            <figure className="min-w-0">
              <div className="relative pb-8 pl-10 md:pb-12 md:pl-12">
                <CdnImage
                  alt={editorial.items.beverage.alt}
                  className="aspect-[4/3] w-full rounded-xl object-cover"
                  fetchPriority="high"
                  height={nanoBanana2Assets.yuzuSparklingTea.height}
                  src={nanoBanana2Assets.yuzuSparklingTea.src}
                  width={nanoBanana2Assets.yuzuSparklingTea.width}
                />
                <CdnImage
                  alt={editorial.items.product.alt}
                  className="absolute bottom-0 left-0 w-2/5 rounded-xl border-4 border-background object-cover shadow-lg"
                  fetchPriority="low"
                  height={nanoBanana2Assets.cherrySneakers.height}
                  src={nanoBanana2Assets.cherrySneakers.src}
                  width={nanoBanana2Assets.cherrySneakers.width}
                />
              </div>
              <figcaption className="mt-5 text-right text-sm text-muted-foreground">
                {editorial.heroCaption}
              </figcaption>
            </figure>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-4 md:px-6" data-testid="nano-banana-2-evidence">
          <nav
            aria-label={editorial.evidenceTitle}
            className="flex flex-wrap gap-x-8 gap-y-4 border-y border-border py-5"
          >
            {editorial.nav.map((label, index) => (
              <a
                className="text-sm underline-offset-4 hover:underline"
                href={`#${evidenceSectionIds[index]}`}
                key={label}
              >
                <span className="mr-2 text-muted-foreground">0{index + 1}</span>
                {label}
              </a>
            ))}
          </nav>

          <section className="scroll-mt-24 py-16 md:py-20" id="products">
            <p className="text-sm text-muted-foreground">01 / {editorial.nav[0]}</p>
            <h2 className="mt-5 text-balance font-serif text-3xl leading-tight md:text-4xl">
              {editorial.evidenceTitle}
            </h2>
            <p className="mt-5 max-w-3xl leading-7 text-muted-foreground">
              {editorial.evidenceBody}
            </p>
            <div className="mt-10 grid gap-8 md:grid-cols-2">
              {(["product", "beverage"] as const).map((id) => (
                <ShowcaseFigure
                  id={id}
                  key={id}
                  layout="card"
                  locale={locale}
                  priority={id === "product"}
                />
              ))}
            </div>
          </section>

          <section className="scroll-mt-24 border-t border-border py-16 md:py-20" id="banners">
            <p className="text-sm text-muted-foreground">02 / {editorial.nav[1]}</p>
            <div className="mt-5 grid items-center gap-10 md:grid-cols-2 md:gap-16">
              <ShowcaseFigure id="banner" layout="bare" locale={locale} />
              <div>
                <h2 className="text-balance font-serif text-3xl leading-tight md:text-4xl">
                  {editorial.items.banner.title}
                </h2>
                <p className="mt-5 leading-7 text-muted-foreground">
                  {editorial.items.banner.body}
                </p>
              </div>
            </div>
          </section>

          <section className="scroll-mt-24 border-t border-border py-16 md:py-20" id="strips">
            <p className="text-sm text-muted-foreground">03 / {editorial.nav[2]}</p>
            <div className="mt-5 grid items-center gap-10 md:grid-cols-[9rem_minmax(0,1fr)] md:gap-16">
              <ShowcaseFigure id="strip" layout="bare" locale={locale} />
              <div>
                <h2 className="text-balance font-serif text-3xl leading-tight md:text-4xl">
                  {editorial.items.strip.title}
                </h2>
                <p className="mt-5 leading-7 text-muted-foreground">{editorial.items.strip.body}</p>
              </div>
            </div>
            <p className="mt-10 border-t border-border pt-6 text-xs leading-6 text-muted-foreground">
              {editorial.evidenceFootnote}
            </p>
          </section>
        </div>

        <section
          aria-labelledby="model-overview-title"
          className="mx-auto w-full max-w-5xl px-4 py-16 md:px-6"
          id="model-overview"
        >
          <p className="text-sm text-muted-foreground">{editorial.overviewEyebrow}</p>
          <h2
            className="mt-3 font-serif text-3xl leading-tight md:text-4xl"
            id="model-overview-title"
          >
            {editorial.overviewTitle}
          </h2>
          <p className="mt-5 max-w-3xl leading-7 text-muted-foreground">{editorial.overviewBody}</p>
          <p className="mt-6 max-w-3xl border-border border-l-2 pl-4 text-sm leading-6 text-muted-foreground">
            {editorial.overviewNote}
          </p>
          <dl className="mt-10 grid border-border/75 border-y sm:grid-cols-2 lg:grid-cols-4">
            {editorial.facts.slice(0, 4).map((fact) => (
              <div
                className="border-border/75 border-b py-4 sm:px-4 lg:border-r lg:border-b-0"
                key={fact.label}
              >
                <dt className="text-[0.68rem] text-muted-foreground tracking-[0.14em]">
                  {fact.label}
                </dt>
                <dd className="mt-2 font-medium text-sm">{fact.title}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section
          aria-labelledby="model-try-title"
          className="mx-auto w-full max-w-5xl px-4 pt-8 md:px-6"
        >
          <p className="text-sm text-muted-foreground">{editorial.tryEyebrow}</p>
          <h2 className="mt-3 font-serif text-3xl leading-tight md:text-4xl" id="model-try-title">
            {editorial.tryTitle}
          </h2>
          <p className="mt-4 max-w-3xl text-pretty leading-7 text-muted-foreground">
            {editorial.tryBody}
          </p>
          <p className="mt-5 max-w-3xl rounded-lg bg-muted/45 px-4 py-3 text-muted-foreground text-sm leading-6">
            {editorial.tryBoundary}
          </p>
        </section>

        <MarketingStyleTryout
          copy={modelGeneratorCopy[locale]}
          generate={generateMarketingToolImage}
          locale={locale}
          modelId={page.modelId as AIModel}
          page={page}
          prompts={[getNanoBanana2TryoutStarter(locale)]}
          styles={nanoBanana2TryoutStyles}
          supportedAspectRatios={model.supportedAspectRatios}
        />

        <section
          aria-labelledby="model-limits-title"
          className="mx-auto w-full max-w-5xl px-4 py-16 md:px-6"
        >
          <p className="text-sm text-muted-foreground">{editorial.limitsEyebrow}</p>
          <h2
            className="mt-3 font-serif text-3xl leading-tight md:text-4xl"
            id="model-limits-title"
          >
            {editorial.limitsTitle}
          </h2>
          <p className="mt-5 max-w-3xl text-pretty leading-7 text-muted-foreground">
            {editorial.limitsBody}
          </p>
          <div className="mt-10 grid gap-8 md:grid-cols-2">
            {editorial.limits.map((limit) => (
              <article className="border-border border-t pt-5" key={limit.label}>
                <p className="text-[12px] text-muted-foreground tracking-[0.08em]">{limit.label}</p>
                <h3 className="mt-2 font-medium text-lg">{limit.title}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-7">{limit.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="model-sources-title" className="border-border border-y">
          <div className="mx-auto w-full max-w-5xl px-4 py-16 md:px-6">
            <p className="text-sm text-muted-foreground">{editorial.sourcesEyebrow}</p>
            <h2
              className="mt-3 font-serif text-3xl leading-tight md:text-4xl"
              id="model-sources-title"
            >
              {editorial.sourcesTitle}
            </h2>
            <p className="mt-4 max-w-3xl text-muted-foreground text-sm leading-6">
              {editorial.sourcesBody}
            </p>
            <div className="mt-10 border-border/80 border-t">
              {editorial.sources.map((source, index) => (
                <a
                  className="group grid gap-3 border-border/80 border-b py-5 hover:text-primary sm:grid-cols-[2rem_1fr_auto] sm:items-center"
                  href={source.href}
                  key={source.href}
                  rel="noreferrer"
                  target="_blank"
                >
                  <span className="font-mono text-muted-foreground text-xs">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span>
                    <span className="block font-semibold">{source.title}</span>
                    <span className="mt-1 block text-muted-foreground text-xs">{source.meta}</span>
                  </span>
                  <span aria-hidden="true">↗</span>
                </a>
              ))}
            </div>
            <div
              className="mt-10 grid items-center gap-8 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"
              data-testid="nano-banana-2-compare"
            >
              <figure className="min-w-0">
                <CdnImage
                  alt={editorial.compareGptAlt}
                  className="aspect-[4/3] w-full rounded-xl object-cover"
                  height={nanoBanana2CompareSibling.height}
                  loading="lazy"
                  src={nanoBanana2CompareSibling.src}
                  width={nanoBanana2CompareSibling.width}
                />
                <figcaption className="mt-3 text-sm text-muted-foreground">
                  {editorial.compareGptLabel}
                </figcaption>
              </figure>
              <div>
                <p className="max-w-xl leading-7 text-muted-foreground">{editorial.compareBody}</p>
                <div className="mt-6">
                  <Button asChild variant="secondary">
                    <a href={getLocalizedPublicPath("/gpt-image-2-vs-nano-banana-2", locale)}>
                      {editorial.compareCta}
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <RelatedTools locale={locale} page={page} />
      </main>
      <PublicFooter />
    </div>
  );
}

function ShowcaseFigure({
  id,
  layout,
  locale,
  priority = false,
}: {
  id: NanoBanana2ShowcaseId;
  layout: "card" | "bare";
  locale: ReturnType<typeof getPublicLocale>;
  priority?: boolean;
}) {
  const editorial = nanoBanana2PageCopy[locale];
  const asset = Object.values(nanoBanana2Assets).find((item) => item.id === id);
  if (!asset) return null;
  const copy = editorial.items[id];

  return (
    <figure>
      <CdnImage
        alt={copy.alt}
        className="w-full rounded-xl object-cover"
        height={asset.height}
        loading={priority ? "eager" : "lazy"}
        src={asset.src}
        style={{ aspectRatio: `${asset.width} / ${asset.height}` }}
        width={asset.width}
      />
      {layout === "card" ? (
        <figcaption className="mt-4">
          <p className="text-sm font-medium">{copy.title}</p>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{copy.body}</p>
        </figcaption>
      ) : null}
      <p className="mt-2 text-xs text-muted-foreground">
        {asset.width} × {asset.height} · {model.name}
      </p>
    </figure>
  );
}
