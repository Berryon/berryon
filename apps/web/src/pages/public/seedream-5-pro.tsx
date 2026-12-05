import type { AIModel } from "@repo/shared";
import { IMAGE_MODEL_REGISTRY } from "@repo/shared";
import { type MetaFunction, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { SeedreamProofThumbnail } from "@/components/public/seedream-proof-thumbnail";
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
import { seedream5ProPageCopy } from "../../../marketing/data/locales/seedream-5-pro-page";
import {
  type Seedream5ProShowcaseId,
  seedream5ProAssets,
  seedream5ProEditSteps,
  seedream5ProOg,
} from "../../../marketing/data/seedream-5-pro-assets";
import {
  getSeedream5ProTryoutStarter,
  seedream5ProTryoutStyles,
} from "../../../marketing/data/seedream-5-pro-tryout-styles";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createBreadcrumbJsonLd, type JsonLd } from "../../../marketing/lib/page-meta";

const model = IMAGE_MODEL_REGISTRY["seedream-5-pro"];
const sectionIds = ["infographics", "edits", "portraits", "posters"] as const;
const sectionAssets = {
  infographics: "infographic",
  edits: "edit",
  portraits: "portrait",
  posters: "poster",
} as const satisfies Record<(typeof sectionIds)[number], Seedream5ProShowcaseId>;

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const locale = getPublicLocale(args.location.pathname);
  const page = getLocalizedModelPages(locale).find(
    (candidate) => candidate.slug === "seedream-5-pro",
  );
  if (!page) return [];
  return createPublicPageMeta({
    canonicalPath: page.route,
    description: page.seo.description,
    imagePath: seedream5ProOg.src,
    title: page.seo.title,
  })(args);
};

export default function Seedream5ProPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const page = getLocalizedModelPages(locale).find(
    (candidate) => candidate.slug === "seedream-5-pro",
  );
  if (!page) return null;

  const editorial = seedream5ProPageCopy[locale];
  const pageUrl = getLocalizedCanonical(page.route, pathname);
  const marketingModelName = getMarketingModelName(page.modelId);
  const referenceCount = model.maxReferenceImages ?? 0;
  const facts = [
    { label: editorial.factLabels.sizes, title: model.supportedSizes.join(" · ") },
    { label: editorial.factLabels.outputs, title: editorial.oneImage },
    { label: editorial.factLabels.references, title: String(referenceCount) },
    { label: editorial.factLabels.ratios, title: model.supportedAspectRatios.join(" · ") },
  ];
  const screenshots = [
    seedream5ProAssets.infographic,
    seedream5ProAssets.poster,
    seedream5ProAssets.portrait,
    seedream5ProAssets.roomSource,
    seedream5ProAssets.roomAnnotated,
    seedream5ProAssets.roomEdit,
  ];
  const jsonLd: JsonLd[] = [
    createBreadcrumbJsonLd([{ name: editorial.productName, path: page.route }], locale),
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
        `${model.supportedSizes.join(" and ")} output`,
        "One image per request",
        `Up to ${referenceCount} reference images`,
      ],
      screenshot: screenshots.map((asset) => ({
        "@type": "ImageObject",
        contentUrl: marketingAssetUrl(asset.src),
        name: screenshotName(asset.id, editorial),
        caption: screenshotAlt(asset.id, editorial),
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
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: page.faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: { "@type": "Answer", text: faq.answer },
      })),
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

        <section className="mx-auto max-w-6xl px-4 pb-12 pt-10 md:px-6 md:pt-14">
          <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
            <div>
              <p className="text-sm text-muted-foreground">{editorial.eyebrow}</p>
              <h1 className="mt-4 text-balance font-serif text-4xl leading-tight md:text-5xl lg:text-6xl">
                <span className="block whitespace-nowrap">{editorial.productName}</span>
                <span className="mt-3 block text-balance text-3xl leading-tight md:text-4xl">
                  {page.title}
                </span>
              </h1>
            </div>
            <ProofStrip locale={locale} />
            <div>
              <p className="text-pretty text-lg leading-8 text-muted-foreground">
                {page.description}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button asChild>
                  <a href="#model-generator">{editorial.tryTitle}</a>
                </Button>
                <Button asChild variant="secondary">
                  <a href="/app">{commonCopy[locale].nav.openCanvas}</a>
                </Button>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-4 md:px-6" data-testid="seedream-5-pro-evidence">
          <nav
            aria-label={editorial.evidenceTitle}
            className="flex flex-wrap gap-x-8 gap-y-4 border-y border-border py-5"
          >
            {editorial.nav.map((label, index) => (
              <a
                className="text-sm underline-offset-4 hover:underline"
                href={`#${sectionIds[index]}`}
                key={label}
              >
                <span className="mr-2 text-muted-foreground">0{index + 1}</span>
                {label}
              </a>
            ))}
          </nav>

          {sectionIds.map((sectionId, index) => {
            const assetId = sectionAssets[sectionId];
            const copy = editorial.items[assetId];
            return (
              <section
                className={`scroll-mt-24 py-16 md:py-20 ${index === 0 ? "" : "border-t border-border"}`}
                id={sectionId}
                key={sectionId}
              >
                <p className="text-sm text-muted-foreground">
                  0{index + 1} / {editorial.nav[index]}
                </p>
                <h2 className="mt-5 text-balance font-serif text-3xl leading-tight md:text-4xl">
                  {copy.title}
                </h2>
                <SectionVisual locale={locale} sectionId={sectionId} />
                <p className="mt-5 max-w-3xl leading-7 text-muted-foreground">{copy.body}</p>
              </section>
            );
          })}
          <p className="border-t border-border pt-6 text-xs leading-6 text-muted-foreground">
            {editorial.evidenceBody}
          </p>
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
          <dl className="mt-10 grid border-border/75 border-y sm:grid-cols-2 lg:grid-cols-4">
            {facts.map((fact) => (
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
          aria-labelledby="seedream-layerize-title"
          className="border-border border-y"
          data-testid="seedream-5-pro-layerize"
        >
          <div className="mx-auto w-full max-w-5xl px-4 py-16 md:px-6">
            <p className="text-sm text-muted-foreground">{editorial.layerizeEyebrow}</p>
            <h2
              className="mt-3 font-serif text-3xl leading-tight md:text-4xl"
              id="seedream-layerize-title"
            >
              {editorial.layerizeTitle}
            </h2>
            <p className="mt-5 max-w-3xl leading-7 text-muted-foreground">
              {editorial.layerizeBody}
            </p>
            <div className="mt-6">
              <Button asChild>
                <a href={getLocalizedPublicPath("/seedream-5-pro-layerize", locale)}>
                  {editorial.layerizeCta}
                </a>
              </Button>
            </div>
            <h3 className="mt-12 font-medium text-lg">{editorial.relatedTitle}</h3>
            <div className="mt-4 flex flex-wrap gap-3">
              {editorial.related.map((link) => (
                <Button asChild key={link.href} variant="secondary">
                  <a href={getLocalizedPublicPath(link.href, locale)}>{link.label}</a>
                </Button>
              ))}
            </div>
          </div>
        </section>

        <section
          aria-labelledby="model-try-title"
          className="mx-auto w-full max-w-5xl px-4 pt-16 md:px-6"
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
          prompts={[getSeedream5ProTryoutStarter(locale)]}
          styles={seedream5ProTryoutStyles}
          supportedAspectRatios={model.supportedAspectRatios}
        />

        <section
          aria-labelledby="seedream-faq-title"
          className="mx-auto w-full max-w-5xl px-4 py-16 md:px-6"
          data-testid="seedream-5-pro-faq"
        >
          <h2 className="font-serif text-3xl leading-tight md:text-4xl" id="seedream-faq-title">
            {editorial.faqTitle}
          </h2>
          <div className="mt-6 divide-y divide-border border-border border-y">
            {page.faqs.map((faq) => (
              <details className="py-5" key={faq.question}>
                <summary className="cursor-pointer font-medium">{faq.question}</summary>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">{faq.answer}</p>
              </details>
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
          </div>
        </section>

        <RelatedTools locale={locale} page={page} />
      </main>
      <PublicFooter />
    </div>
  );
}

function SectionVisual({
  locale,
  sectionId,
}: {
  locale: ReturnType<typeof getPublicLocale>;
  sectionId: (typeof sectionIds)[number];
}) {
  if (sectionId === "edits") return <EditStrip locale={locale} />;
  return <ProofFigure id={sectionAssets[sectionId]} locale={locale} />;
}

function ProofStrip({ locale }: { locale: ReturnType<typeof getPublicLocale> }) {
  const editorial = seedream5ProPageCopy[locale];
  const thumbs = [
    seedream5ProAssets.infographic,
    seedream5ProAssets.roomEdit,
    seedream5ProAssets.portrait,
    seedream5ProAssets.poster,
  ] as const;

  return (
    <figure className="min-w-0 lg:row-span-2" data-testid="seedream-5-pro-proof-strip">
      <p className="text-sm text-muted-foreground">{editorial.proofCaption}</p>
      <ul className="mt-3 grid grid-cols-2 gap-3">
        {thumbs.map((asset, index) => {
          const copy = stripCopy(asset.id, editorial);
          return (
            <li key={asset.src}>
              <a className="block rounded-xl" href={`#${sectionIds[index]}`}>
                <SeedreamProofThumbnail alt={copy.alt} asset={asset} first={index === 0} />
                <span className="mt-2 block text-sm font-medium">{copy.strip}</span>
              </a>
            </li>
          );
        })}
      </ul>
      <figcaption className="mt-3 text-sm text-muted-foreground">
        {editorial.heroCaption}
      </figcaption>
    </figure>
  );
}

function EditStrip({ locale }: { locale: ReturnType<typeof getPublicLocale> }) {
  const editorial = seedream5ProPageCopy[locale];

  return (
    <ol className="mt-8 grid gap-4 md:grid-cols-3" data-testid="seedream-5-pro-edit-steps">
      {seedream5ProEditSteps.map((asset, index) => {
        const step = editorial.editSteps[index];
        return (
          <li key={asset.src}>
            <figure>
              <CdnImage
                alt={step.alt}
                className="w-full rounded-xl object-contain"
                height={asset.height}
                loading="lazy"
                src={asset.src}
                style={{ aspectRatio: `${asset.width} / ${asset.height}` }}
                width={asset.width}
              />
              <figcaption className="mt-3 text-sm font-medium">{step.label}</figcaption>
              <p className="mt-1 text-xs text-muted-foreground">
                {asset.width} × {asset.height}
                {asset.generated ? ` · ${editorial.productName}` : ""}
              </p>
            </figure>
          </li>
        );
      })}
    </ol>
  );
}

function ProofFigure({
  id,
  locale,
}: {
  id: Exclude<Seedream5ProShowcaseId, "edit">;
  locale: ReturnType<typeof getPublicLocale>;
}) {
  const editorial = seedream5ProPageCopy[locale];
  const asset = showcaseAsset(id);
  if (!asset) return null;
  const copy = editorial.items[id];

  return (
    <figure className="mt-8">
      <CdnImage
        alt={copy.alt}
        className="w-full rounded-xl object-contain"
        height={asset.height}
        loading="lazy"
        src={asset.src}
        style={{ aspectRatio: `${asset.width} / ${asset.height}` }}
        width={asset.width}
      />
      <figcaption className="mt-3 text-xs text-muted-foreground">
        {asset.width} × {asset.height} · {editorial.productName}
      </figcaption>
    </figure>
  );
}

function showcaseAsset(id: Seedream5ProShowcaseId) {
  return Object.values(seedream5ProAssets).find((item) => item.id === id);
}

function stripCopy(
  id: (typeof seedream5ProAssets)[keyof typeof seedream5ProAssets]["id"],
  editorial: (typeof seedream5ProPageCopy)["en"],
) {
  const copies = {
    infographic: editorial.items.infographic,
    poster: editorial.items.poster,
    portrait: editorial.items.portrait,
    edit: editorial.items.edit,
    source: editorial.items.edit,
    marked: editorial.items.edit,
  };
  return copies[id];
}

function screenshotName(
  id: (typeof seedream5ProAssets)[keyof typeof seedream5ProAssets]["id"],
  editorial: (typeof seedream5ProPageCopy)["en"],
) {
  const names = {
    infographic: editorial.items.infographic.title,
    poster: editorial.items.poster.title,
    portrait: editorial.items.portrait.title,
    edit: editorial.items.edit.title,
    source: editorial.editSteps[0].label,
    marked: editorial.editSteps[1].label,
  };
  return names[id];
}

function screenshotAlt(
  id: (typeof seedream5ProAssets)[keyof typeof seedream5ProAssets]["id"],
  editorial: (typeof seedream5ProPageCopy)["en"],
) {
  const alts = {
    infographic: editorial.items.infographic.alt,
    poster: editorial.items.poster.alt,
    portrait: editorial.items.portrait.alt,
    edit: editorial.editSteps[2].alt,
    source: editorial.editSteps[0].alt,
    marked: editorial.editSteps[1].alt,
  };
  return alts[id];
}
