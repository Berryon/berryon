import type { AspectRatio, VideoModel } from "@repo/shared";
import { IMAGE_MODEL_REGISTRY, VIDEO_MODEL_REGISTRY } from "@repo/shared";
import type { MetaFunction } from "react-router";
import { Link, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicModelGenerator } from "@/components/public/public-model-generator";
import { RelatedTools } from "@/components/public/tool-page-footer";
import {
  createPublicLocaleLinks,
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
  getPublicRoute,
} from "@/lib/public-locale";
import { getDefaultSocialImageMeta } from "@/lib/public-social-meta";
import { getMarketingModelName } from "../../../marketing/components/marketing/marketing-model-routing";
import { getLocalizedModelPages, getPromptsBySlugs } from "../../../marketing/data";
import { componentCopy } from "../../../marketing/data/locales/components";
import { modelProfileUi } from "../../../marketing/data/model-profiles/ui";
import {
  seedance20ProofClips,
  seedance20ProofFacts,
} from "../../../marketing/data/seedance-2-0-proof";
import { buildLaunchIntentUrl } from "../../../marketing/lib/launch-intent";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createBreadcrumbJsonLd, type JsonLd } from "../../../marketing/lib/page-meta";
import { getLocalizedPromptDetailPath } from "../../../marketing/lib/prompt-routes";
import { siteUrl } from "../../../marketing/lib/routes";

const seedance20FactsLine = [
  seedance20ProofFacts.model,
  seedance20ProofFacts.duration,
  seedance20ProofFacts.resolution,
  seedance20ProofFacts.aspect,
].join(" · ");

function getPage(pathname: string) {
  const locale = getPublicLocale(pathname);
  const route = getPublicRoute(pathname);
  return getLocalizedModelPages(locale).find((page) => page.route === route);
}

export const handle = { indexable: true };
export const meta: MetaFunction = ({ location }) => {
  const page = getPage(location.pathname);
  if (!page) return [];
  const canonical = getLocalizedCanonical(page.route, location.pathname);
  const image = page.slug === "seedance-2-0" ? seedance20ProofClips[0].poster : undefined;
  return [
    { title: page.seo.title },
    { name: "description", content: page.seo.description },
    { property: "og:title", content: page.seo.title },
    { property: "og:description", content: page.seo.description },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "Berryon" },
    { property: "og:url", content: canonical },
    ...(image
      ? [{ property: "og:image", content: image }]
      : getDefaultSocialImageMeta(getPublicLocale(location.pathname))),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: page.seo.title },
    { name: "twitter:description", content: page.seo.description },
    ...(image ? [{ name: "twitter:image", content: image }] : []),
    ...createPublicLocaleLinks(page.route, location.pathname),
  ];
};

export default function ModelPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = componentCopy[locale].modelPage;
  const profileUi = modelProfileUi[locale];
  const seedanceProof = copy.seedanceProof;
  const page = getPage(pathname);
  if (!page) return null;

  const imageModel = IMAGE_MODEL_REGISTRY[page.modelId as keyof typeof IMAGE_MODEL_REGISTRY];
  const videoModel = VIDEO_MODEL_REGISTRY[page.modelId as keyof typeof VIDEO_MODEL_REGISTRY];
  const model = imageModel ?? videoModel;
  if (!model) return null;

  const prompts = getPromptsBySlugs(page.relatedPrompts);
  const outputControl = imageModel
    ? `${imageModel.maxImages} ${copy.imageOutputs}`
    : `${videoModel?.supportedDurations[0]}-${videoModel?.supportedDurations.at(-1)}${copy.secondsVideo}`;
  const pageUrl = getLocalizedCanonical(page.route, pathname);
  const marketingModelName = getMarketingModelName(page.modelId);
  const modelCapabilities = [
    ...page.bestFor,
    ...model.supportedAspectRatios,
    ...(imageModel?.supportsCustomDimensions ? ["Custom pixel dimensions"] : []),
    ...(imageModel?.supportsQuality ? ["Quality tiers"] : []),
    outputControl,
  ];
  const jsonLd: JsonLd[] = [
    createBreadcrumbJsonLd([{ name: page.title, path: page.route }], locale),
    ...(page.faqs.length > 0
      ? [
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: page.faqs.map((faq) => ({
              "@type": "Question",
              name: faq.question,
              acceptedAnswer: { "@type": "Answer", text: faq.answer },
            })),
          },
        ]
      : []),
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      "@id": `${pageUrl}#model`,
      name: marketingModelName,
      description: page.description,
      url: pageUrl,
      applicationCategory: "DesignApplication",
      applicationSubCategory: `${model.provider} model route`,
      operatingSystem: "Web",
      featureList: modelCapabilities,
      sameAs: page.referenceLinks.map((reference) => reference.href),
      citation: page.referenceLinks.map((reference) => ({
        "@type": "CreativeWork",
        name: reference.title,
        url: reference.href,
      })),
      ...(imageModel || videoModel
        ? {
            potentialAction: {
              "@type": "CreateAction",
              target: {
                "@type": "EntryPoint",
                urlTemplate: `${pageUrl}#model-generator`,
              },
            },
          }
        : {}),
    },
    ...(prompts.length > 0
      ? [
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            "@id": `${pageUrl}#prompt-presets`,
            name: `${marketingModelName} runnable prompt presets`,
            mainEntityOfPage: pageUrl,
            itemListElement: prompts.map((prompt, index) => ({
              "@type": "ListItem",
              position: index + 1,
              url: siteUrl(getLocalizedPromptDetailPath(prompt, locale)),
              item: {
                "@type": "CreativeWork",
                name: prompt.title,
                description: prompt.description,
                image: absoluteAssetUrl(prompt.thumbnail),
                text: prompt.prompt,
                encodingFormat: prompt.mediaType,
                keywords: [...prompt.category, prompt.recommendedModel],
                potentialAction: {
                  "@type": "CreateAction",
                  target: {
                    "@type": "EntryPoint",
                    urlTemplate: `${pageUrl}#prompt=${encodeURIComponent(prompt.slug)}`,
                  },
                },
              },
            })),
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static schema data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd),
          }}
          type="application/ld+json"
        />

        {page.slug === "seedance-2-0" ? (
          <Seedance20Hero locale={locale} provider={model.provider} title={page.title} />
        ) : (
          <section className="mx-auto w-full max-w-352 px-4 pt-16 pb-6 md:px-6">
            <div className="max-w-4xl">
              <span className="rounded-full border border-border bg-muted/40 px-3 py-1 text-muted-foreground text-xs">
                {model.provider}
              </span>
              <h1 className="mt-5 max-w-3xl font-serif text-5xl font-semibold leading-[0.98] tracking-[-0.04em] md:text-6xl">
                {page.title}
              </h1>
              <p className="mt-5 max-w-2xl text-muted-foreground leading-7">{page.description}</p>
            </div>
          </section>
        )}

        {page.slug === "seedance-2-0" ? <Seedance20Proof locale={locale} /> : null}

        {imageModel ? (
          <PublicModelGenerator
            kind="image"
            locale={locale}
            page={page}
            preview={prompts[0] ? { alt: prompts[0].title, src: prompts[0].thumbnail } : undefined}
            prompts={prompts}
            supportedAspectRatios={imageModel.supportedAspectRatios as readonly AspectRatio[]}
          />
        ) : null}

        {videoModel ? (
          <PublicModelGenerator
            className={
              page.slug === "seedance-2-0"
                ? "mx-auto mt-4 mb-8 w-full max-w-352 scroll-mt-28 px-4 md:px-6"
                : undefined
            }
            initialAspectRatio={page.slug === "seedance-2-0" ? "16:9" : undefined}
            initialDuration={page.slug === "seedance-2-0" ? 15 : undefined}
            initialPrompt={page.slug === "seedance-2-0" ? seedance20ProofClips[0].prompt : ""}
            initialResolution={page.slug === "seedance-2-0" ? "720p" : undefined}
            kind="video"
            locale={locale}
            modelIds={
              page.slug === "seedance-2-0"
                ? (["seedance-2.0", "seedance-2.0-fast"] as const)
                : ([page.modelId] as readonly VideoModel[])
            }
            preview={
              page.slug === "seedance-2-0"
                ? {
                    alt: seedanceProof.clips[seedance20ProofClips[0].id].videoLabel,
                    poster: seedance20ProofClips[0].poster,
                    src: seedance20ProofClips[0].src,
                  }
                : undefined
            }
            slug={page.slug}
            title={page.title}
          />
        ) : null}

        {page.slug === "seedance-2-0" ? (
          <Seedance20Notes description={page.description} locale={locale} />
        ) : null}

        {page.slug === "seedance-2-0" && (
          <section className="mx-auto w-full max-w-352 px-4 pb-12 md:px-6">
            <h2 className="font-serif text-3xl">{profileUi.variants}</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {["seedance-2.0", "seedance-2.0-fast"].map((id) => {
                const variant = VIDEO_MODEL_REGISTRY[id as keyof typeof VIDEO_MODEL_REGISTRY];
                return (
                  <a
                    key={id}
                    href={buildLaunchIntentUrl({ modelId: id })}
                    className="rounded-xl border border-border p-5"
                  >
                    <h3 className="font-medium">{variant.name} ↗</h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {variant.supportedResolutions?.join(" · ")}
                    </p>
                    <p className="mt-2 text-sm">{profileUi.try}</p>
                  </a>
                );
              })}
            </div>
          </section>
        )}

        {page.proofs.length > 0 ? (
          <section
            className="mx-auto w-full max-w-352 px-4 pb-16 md:px-6"
            data-testid="model-proofs"
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                  {copy.verifiedExamples}
                </p>
                <h2 className="mt-3 font-serif text-4xl leading-none md:text-5xl">
                  {copy.verifiedExamplesTitle} {model.name}
                </h2>
              </div>
            </div>
            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              {page.proofs.map((proof, index) => (
                <figure
                  className={index === 0 ? "min-w-0 sm:col-span-2" : "min-w-0"}
                  key={proof.id}
                >
                  <div className="overflow-hidden rounded-xl border border-border bg-muted">
                    <CdnImage
                      alt={proof.title}
                      className="w-full object-cover"
                      height={proof.height}
                      loading={index === 0 ? "eager" : "lazy"}
                      src={proof.src}
                      width={proof.width}
                    />
                  </div>
                  <figcaption className="pt-3">
                    <h3 className="font-medium text-lg">{proof.title}</h3>
                    <p className="mt-1 max-w-2xl text-muted-foreground text-sm leading-6">
                      {proof.caption}
                    </p>
                    <details className="mt-2 text-sm">
                      <summary className="cursor-pointer text-muted-foreground">
                        {copy.seedanceProof.promptLabel}
                      </summary>
                      <p className="mt-2 text-muted-foreground leading-6" lang="en">
                        {proof.prompt}
                      </p>
                    </details>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        ) : null}

        <section
          className="mx-auto w-full max-w-352 px-4 pb-20 md:px-6"
          data-testid="model-registry-facts"
        >
          <div className="grid gap-8 border-border/75 border-y py-8 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                {copy.registryFacts}
              </p>
              <h2 className="mt-3 font-serif text-4xl">{model.name}</h2>
            </div>
            <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2" data-testid="model-facts">
              {[
                [copy.modelId, model.id],
                [copy.provider, model.provider],
                [copy.aspectRatios, model.supportedAspectRatios.join(", ")],
                [copy.outputControl, outputControl],
              ].map(([label, value]) => (
                <article key={label}>
                  <p className="text-muted-foreground text-xs">{label}</p>
                  <p className="mt-2 text-sm">{value}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="py-20" data-testid="model-practical-notes">
          <div className="mx-auto grid w-full max-w-352 gap-8 px-4 md:px-6 lg:grid-cols-[0.72fr_1.28fr]">
            <div>
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                {copy.practicalNotes}
              </p>
              <h2 className="mt-4 font-serif text-4xl leading-none md:text-5xl">
                {copy.practicalNotesTitle}
              </h2>
            </div>
            <div className="grid border-border/75 border-t md:grid-cols-3">
              {page.practicalNotes.map((item) => (
                <article
                  className="border-border/75 border-b py-5 md:px-5 md:not-last:border-r"
                  key={item.title}
                >
                  <p className="font-medium text-sm">{item.title}</p>
                  <p className="mt-3 text-muted-foreground text-sm leading-6">{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          className="mx-auto grid w-full max-w-352 gap-8 px-4 py-20 md:px-6 lg:grid-cols-[0.68fr_1.32fr]"
          data-testid="model-limits"
        >
          <div>
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {copy.limits}
            </p>
            <h2 className="mt-5 font-serif text-4xl leading-none md:text-5xl">
              {copy.limitsTitle}
            </h2>
          </div>
          <div className="grid border-border/75 border-t md:grid-cols-2">
            {page.limits.map((item) => (
              <article
                className="border-border/75 border-b py-6 md:px-5 md:odd:border-r"
                key={item.title}
              >
                <h3 className="font-serif text-2xl leading-tight">{item.title}</h3>
                <p className="mt-4 text-muted-foreground text-sm leading-7">
                  {item.href ? (
                    <Link to={getLocalizedPublicPath(item.href, locale)} className="underline">
                      {item.body}
                    </Link>
                  ) : (
                    item.body
                  )}
                </p>
              </article>
            ))}
          </div>
        </section>

        {prompts.length > 0 ? (
          <section className="mx-auto w-full max-w-352 px-4 py-20 md:px-6">
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {copy.relatedPrompts}
            </p>
            <h2 className="mt-4 font-serif text-4xl leading-none md:text-5xl">
              {copy.relatedPromptsTitlePrefix} {model.name}
            </h2>
            <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {prompts.map((prompt) => (
                <a
                  className="overflow-hidden rounded-xl border border-border bg-card"
                  href={`${getLocalizedPublicPath("/prompts", locale)}#prompt-grid-detail-${prompt.slug}`}
                  key={prompt.slug}
                >
                  <CdnImage
                    alt=""
                    className="aspect-square w-full object-cover"
                    loading="lazy"
                    src={prompt.thumbnail}
                  />
                  <div className="p-4">
                    <h3 className="font-medium">{prompt.title}</h3>
                    <p className="mt-2 text-muted-foreground text-xs">
                      {prompt.recommendedModel} · {prompt.aspectRatio}
                    </p>
                  </div>
                </a>
              ))}
            </div>
          </section>
        ) : null}

        {page.faqs.length > 0 ? (
          <section className="mx-auto w-full max-w-352 px-4 py-20 md:px-6" data-testid="model-faq">
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {copy.faqEyebrow}
            </p>
            <h2 className="mt-4 font-serif text-4xl leading-none md:text-5xl">{copy.faqTitle}</h2>
            <div className="mt-8 grid gap-4 border-border/75 border-t md:grid-cols-2">
              {page.faqs.map((faq) => (
                <details className="border-border/75 border-b py-5 md:px-5" key={faq.question}>
                  <summary className="cursor-pointer font-medium">{faq.question}</summary>
                  <p className="mt-3 text-muted-foreground text-sm leading-7">{faq.answer}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}

        <section className="py-16" data-testid="model-reference-links">
          <div className="mx-auto grid w-full max-w-352 gap-8 px-4 md:px-6 lg:grid-cols-[0.68fr_1.32fr]">
            <div>
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                {copy.externalReferences}
              </p>
              <h2 className="mt-5 font-serif text-4xl leading-none md:text-5xl">
                {copy.externalReferencesTitle}
              </h2>
            </div>
            <div className="grid border-border/75 border-t md:grid-cols-2">
              {page.referenceLinks.map((reference) => (
                <a
                  className="border-border/75 border-b py-6 transition hover:pl-3 hover:bg-card/25 md:px-5 md:odd:border-r"
                  href={reference.href}
                  key={reference.href}
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.16em]">
                    {reference.source}
                  </p>
                  <h3 className="mt-4 font-serif text-2xl leading-tight">{reference.title}</h3>
                  <p className="mt-4 text-muted-foreground text-sm leading-7">{reference.note}</p>
                  <p className="mt-5 font-medium text-sm">{copy.openReference}</p>
                </a>
              ))}
            </div>
          </div>
        </section>

        <RelatedTools page={page} locale={locale} />
      </main>
      <PublicFooter />
    </div>
  );
}

function Seedance20Hero({
  locale,
  provider,
  title,
}: {
  locale: ReturnType<typeof getPublicLocale>;
  provider: string;
  title: string;
}) {
  const proof = componentCopy[locale].modelPage.seedanceProof;
  return (
    <section className="mx-auto w-full max-w-352 px-4 pt-6 pb-1 md:px-6 md:pt-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <span className="rounded-full border border-border bg-muted/40 px-3 py-1 text-muted-foreground text-xs">
            {provider}
          </span>
          <h1 className="mt-3 max-w-4xl font-serif text-4xl font-semibold leading-[1.02] tracking-[-0.04em] md:text-5xl">
            {title}
          </h1>
          <p className="mt-2 text-muted-foreground text-sm">{seedance20FactsLine}</p>
        </div>
        <a
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
          href="#model-generator"
        >
          {proof.tryCta}
        </a>
      </div>
    </section>
  );
}

function Seedance20Proof({ locale }: { locale: ReturnType<typeof getPublicLocale> }) {
  const seedanceProof = componentCopy[locale].modelPage.seedanceProof;
  return (
    <section
      className="mx-auto w-full max-w-352 px-4 pt-4 md:px-6"
      data-testid="seedance-video-proof"
    >
      <h2 className="mb-3 text-sm font-medium">{seedanceProof.title}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {seedance20ProofClips.map((clip) => {
          const clipCopy = seedanceProof.clips[clip.id];
          return (
            <figure className="min-w-0" key={clip.id}>
              <video
                aria-label={clipCopy.videoLabel}
                className="aspect-video w-full rounded-xl bg-black object-cover"
                controls
                crossOrigin="anonymous"
                muted
                playsInline
                poster={clip.poster}
                preload="metadata"
                src={clip.src}
              />
              <figcaption className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="font-medium text-sm">{clipCopy.title}</p>
                <p className="text-muted-foreground text-xs">{seedance20FactsLine}</p>
              </figcaption>
              <details className="mt-2 rounded-xl bg-muted/40 px-3 py-2">
                <summary className="cursor-pointer font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                  {seedanceProof.promptLabel}
                </summary>
                <p className="mt-2 text-muted-foreground text-sm leading-6" lang="en">
                  {clip.prompt}
                </p>
              </details>
            </figure>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <a
          className="rounded-full border border-border px-4 py-2 text-sm"
          href={getLocalizedPublicPath("/seedance-2-5-vs-2-0", locale)}
        >
          {seedanceProof.compareCta}
        </a>
        <a
          className="rounded-full border border-border px-4 py-2 text-sm"
          href={getLocalizedPublicPath("/seedance-2-5", locale)}
        >
          {seedanceProof.toolCta}
        </a>
      </div>
    </section>
  );
}

function Seedance20Notes({
  description,
  locale,
}: {
  description: string;
  locale: ReturnType<typeof getPublicLocale>;
}) {
  const seedanceProof = componentCopy[locale].modelPage.seedanceProof;
  return (
    <section className="mx-auto w-full max-w-352 px-4 pb-8 md:px-6">
      <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
        {seedanceProof.eyebrow}
      </p>
      <p className="mt-4 max-w-3xl text-muted-foreground leading-7">{description}</p>
      <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-7">{seedanceProof.body}</p>
    </section>
  );
}

function absoluteAssetUrl(src: string) {
  return new URL(marketingAssetUrl(src), siteUrl("/")).href;
}
