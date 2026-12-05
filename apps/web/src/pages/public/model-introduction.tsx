import { ArrowUpRight } from "@phosphor-icons/react";
import {
  type AIModel,
  IMAGE_MODEL_REGISTRY,
  VIDEO_MODEL_REGISTRY,
  type VideoAspectRatio,
  type VideoModel,
  type VideoResolution,
} from "@repo/shared";
import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicModelGenerator } from "@/components/public/public-model-generator";
import { getVideoRequestResolution } from "@/lib/generation-params";
import {
  createPublicLocaleLinks,
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
  getPublicRoute,
} from "@/lib/public-locale";
import { getDefaultSocialImageMeta } from "@/lib/public-social-meta";
import { modelProfiles } from "../../../marketing/data/model-profiles";
import {
  type ModelProfileExample,
  modelProfileExamples,
} from "../../../marketing/data/model-profiles/examples";
import type { ModelProfile } from "../../../marketing/data/model-profiles/types";
import { modelProfileUi } from "../../../marketing/data/model-profiles/ui";
import type { MarketingPrompt } from "../../../marketing/data/schemas";
import type { MarketingLocale } from "../../../marketing/lib/i18n";
import { buildLaunchIntentUrl } from "../../../marketing/lib/launch-intent";
import { marketingAssets, marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createBreadcrumbJsonLd } from "../../../marketing/lib/page-meta";

const models = { ...IMAGE_MODEL_REGISTRY, ...VIDEO_MODEL_REGISTRY };
function getProfile(pathname: string) {
  return modelProfiles.find((profile) => `/${profile.slug}` === getPublicRoute(pathname));
}

export const handle = { indexable: true };
export const meta: MetaFunction = ({ location }) => {
  const profile = getProfile(location.pathname);
  if (!profile) return [];
  const copy = profile.copy[getPublicLocale(location.pathname)];
  const title = `${profile.name} — ${copy.headline} | Berryon`;
  const description = copy.seoDescription ?? copy.summary;
  const example = modelProfileExamples.find((item) => item.slug === profile.slug);
  const image = example ? marketingAssetUrl(example.poster ?? example.src) : undefined;
  return [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { property: "og:url", content: getLocalizedCanonical(`/${profile.slug}`, location.pathname) },
    { name: "twitter:card", content: "summary_large_image" },
    ...(image
      ? [
          { property: "og:image", content: image },
          { name: "twitter:image", content: image },
        ]
      : getDefaultSocialImageMeta(getPublicLocale(location.pathname))),
    ...createPublicLocaleLinks(`/${profile.slug}`, location.pathname),
  ];
};

export default function ModelIntroductionPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const ui = modelProfileUi[locale];
  const profile = getProfile(pathname);
  if (!profile) return null;
  const copy = profile.copy[locale];
  const heading = copy.h1 ?? profile.name;
  const headingClass = copy.h1
    ? "mt-4 max-w-4xl font-serif text-4xl leading-tight tracking-tight md:text-5xl"
    : "mt-4 font-serif text-5xl tracking-tight md:text-7xl";
  const visualFirst = profile.layout === "visual";
  const { workflow, faqs } = copy;
  const examples = modelProfileExamples.filter((item) => item.slug === profile.slug);
  const firstExample = examples.find((example) => !example.beforeSrc);
  const isImageProfile = firstExample?.kind === "image";
  const imageModel = isImageProfile
    ? IMAGE_MODEL_REGISTRY[profile.modelIds[0] as AIModel]
    : undefined;
  const imagePrompts: MarketingPrompt[] = examples
    .filter((example) => example.kind === "image" && !example.beforeSrc)
    .map((example) => ({
      slug: example.id,
      title: example.title[locale],
      description: example.title[locale],
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: example.modelId,
      compatibleModels: [...profile.modelIds],
      thumbnail: example.src,
      aspectRatio: example.aspectRatio.replace(":", " / "),
      prompt: example.prompt,
      suggestedParams: { aspectRatio: example.aspectRatio, imageSize: example.imageSize },
      featured: false,
    }));
  const canonical = getLocalizedCanonical(`/${profile.slug}`, pathname);
  const schema = [
    createBreadcrumbJsonLd([{ name: profile.name, path: `/${profile.slug}` }], locale),
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      url: canonical,
      name: profile.name,
      description: copy.summary,
      applicationCategory: "DesignApplication",
      operatingSystem: "Web",
      ...(firstExample
        ? {
            potentialAction: {
              "@type": "CreateAction",
              target: { "@type": "EntryPoint", urlTemplate: `${canonical}#model-generator` },
            },
          }
        : {}),
      citation: profile.sources.map((source) => ({
        "@type": "CreativeWork",
        name: source.title,
        url: source.href,
      })),
    },
    ...(faqs?.length
      ? [
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faqs.map((faq) => ({
              "@type": "Question",
              name: faq.question,
              acceptedAnswer: { "@type": "Answer", text: faq.answer },
            })),
          },
        ]
      : []),
  ];
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-352 px-4 pb-24 md:px-6"
        data-testid="model-introduction"
      >
        <script
          type="application/ld+json"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
        <header
          className={
            visualFirst
              ? "max-w-3xl pt-10 pb-6 md:pt-14"
              : "grid gap-8 pt-16 pb-12 md:grid-cols-[1.5fr_1fr] md:items-end md:pt-24"
          }
        >
          <div>
            <p className="text-xs tracking-widest text-muted-foreground">{ui.eyebrow}</p>
            {copy.h1 ? (
              <p className="mt-4 text-sm tracking-wide text-muted-foreground">{profile.name}</p>
            ) : null}
            <h1 className={headingClass}>{heading}</h1>
            {copy.headline === heading ? null : (
              <p className="mt-5 text-2xl leading-snug md:text-3xl">{copy.headline}</p>
            )}
          </div>
          <p
            className={
              visualFirst
                ? "mt-4 max-w-2xl text-muted-foreground leading-7"
                : "max-w-lg text-muted-foreground leading-7"
            }
          >
            {copy.summary}
          </p>
        </header>
        {visualFirst ? (
          <ModelProfileExamples examples={examples} locale={locale} profile={profile} ui={ui} />
        ) : null}
        {imageModel && firstExample?.kind === "image" ? (
          <PublicModelGenerator
            kind="image"
            locale={locale}
            modelIds={profile.modelIds as readonly AIModel[]}
            page={{
              modelId: profile.modelIds[0],
              route: `/${profile.slug}`,
              slug: profile.slug,
              title: profile.name,
            }}
            preview={{ alt: firstExample.title[locale], src: firstExample.src }}
            prompts={imagePrompts}
            supportedAspectRatios={imageModel.supportedAspectRatios}
          />
        ) : firstExample?.kind === "video" ? (
          <PublicModelGenerator
            initialAspectRatio={firstExample.aspectRatio as VideoAspectRatio}
            initialDuration={firstExample.duration}
            initialPrompt={firstExample.prompt}
            initialResolution={firstExample.resolution as VideoResolution | undefined}
            kind="video"
            locale={locale}
            modelIds={profile.modelIds as readonly VideoModel[]}
            preview={{
              alt: firstExample.title[locale],
              poster: firstExample.poster,
              src: firstExample.src,
            }}
            promptPresets={examples.map((example) => ({
              aspectRatio: example.aspectRatio as VideoAspectRatio,
              id: example.id,
              modelId: example.modelId as VideoModel,
              prompt: example.prompt,
              preview: {
                alt: example.title[locale],
                poster: example.poster,
                src: example.src,
              },
              duration: example.duration,
              resolution: example.resolution as VideoResolution | undefined,
              title: example.title[locale],
            }))}
            slug={profile.slug}
            title={profile.name}
          />
        ) : null}
        {visualFirst ? null : (
          <ModelProfileExamples examples={examples} locale={locale} profile={profile} ui={ui} />
        )}
        {visualFirst ? null : (
          <>
            <section className="mt-20 border-border border-t pt-8">
              <h2 className="font-serif text-3xl">{ui.capabilities}</h2>
              <div className="mt-8 grid gap-8 md:grid-cols-3">
                {copy.capabilities.map((capability) => (
                  <article key={capability.title}>
                    <h3 className="font-medium text-lg">{capability.title}</h3>
                    <p className="mt-3 text-sm text-muted-foreground leading-7">
                      {capability.body}
                    </p>
                  </article>
                ))}
              </div>
            </section>
            {copy.useCases.length ? (
              <section className="mt-16 border-border border-t pt-8">
                <h2 className="font-serif text-3xl">{ui.useCases}</h2>
                <div className="mt-8 grid gap-8 md:grid-cols-3">
                  {copy.useCases.map((item) => (
                    <article key={item.title}>
                      <h3 className="font-medium text-lg">{item.title}</h3>
                      <p className="mt-3 text-sm text-muted-foreground leading-7">{item.body}</p>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}
            {workflow.length ? (
              <section className="mt-16 border-border border-t pt-8">
                <h2 className="font-serif text-3xl">{ui.workflow}</h2>
                <ol className="mt-8 grid gap-8 md:grid-cols-3">
                  {workflow.map((item, index) => (
                    <li key={item.title}>
                      <p className="text-xs text-muted-foreground">0{index + 1}</p>
                      <h3 className="mt-3 font-medium text-lg">{item.title}</h3>
                      <p className="mt-3 text-sm text-muted-foreground leading-7">{item.body}</p>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
          </>
        )}
        <section className="mt-16 grid gap-10 rounded-2xl bg-muted/60 p-6 md:grid-cols-2 md:p-9">
          <div>
            <h2 className="font-serif text-3xl">{ui.guide}</h2>
            <div className="mt-6 divide-y divide-border">
              {profile.modelIds.map((id) => {
                const model = models[id as keyof typeof models];
                return (
                  <a
                    key={id}
                    href={buildLaunchIntentUrl({ modelId: id })}
                    className="flex items-center justify-between gap-4 py-4"
                  >
                    <div>
                      <h3 className="font-medium">{model.name}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {ui.ratios}: {model.supportedAspectRatios.join(" · ")}
                      </p>
                      {"supportedDurations" in model && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {ui.duration}: {model.supportedDurations.join(" / ")}s
                        </p>
                      )}
                      {"supportedSizes" in model && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {ui.imageSizes}: {model.supportedSizes.join(" · ")}
                        </p>
                      )}
                      {"maxImages" in model && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {ui.outputs}: {model.fixedOutputCount ?? model.maxImages}
                        </p>
                      )}
                      {"supportsQuality" in model && model.supportsQuality ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {ui.quality}: {ui.available}
                        </p>
                      ) : null}
                      {"supportedResolutions" in model && model.supportedResolutions?.length ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {ui.resolutions}: {model.supportedResolutions.join(" · ")}
                        </p>
                      ) : null}
                      {"maxReferenceImages" in model && model.maxReferenceImages ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {ui.references}: {model.maxReferenceImages}
                        </p>
                      ) : null}
                    </div>
                    <ArrowUpRight aria-hidden className="size-5 shrink-0" />
                  </a>
                );
              })}
            </div>
          </div>
          <div>
            <h2 className="font-serif text-3xl">{ui.limits}</h2>
            <p className="mt-6 text-sm text-muted-foreground leading-7">{copy.limits}</p>
          </div>
        </section>
        {profile.relatedSlugs.length ? (
          <section className="mt-16 border-border border-t pt-8">
            <h2 className="font-serif text-3xl">{ui.related}</h2>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {profile.relatedSlugs.map((slug) => {
                const related = modelProfiles.find((item) => item.slug === slug);
                return related ? (
                  <a
                    className="rounded-xl border border-border p-4 hover:bg-muted"
                    href={getLocalizedPublicPath(`/${related.slug}`, locale)}
                    key={slug}
                  >
                    <span className="font-medium">{related.name}</span>
                    <ArrowUpRight aria-hidden className="ml-2 inline size-4" />
                  </a>
                ) : null;
              })}
            </div>
          </section>
        ) : null}
        {faqs.length ? (
          <section className="mt-16 border-border border-t pt-8">
            <h2 className="font-serif text-3xl">{ui.faq}</h2>
            <div className="mt-6 divide-y divide-border border-border border-y">
              {faqs.map((faq) => (
                <details className="py-5" key={faq.question}>
                  <summary className="cursor-pointer font-medium">{faq.question}</summary>
                  <p className="mt-3 text-sm text-muted-foreground leading-7">{faq.answer}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}
        <section className="mt-16">
          <p className="text-xs text-muted-foreground">{ui.official}</p>
          <h2 className="mt-3 font-serif text-3xl">{ui.sources}</h2>
          <div className="mt-6 divide-y divide-border border-border border-y">
            {profile.sources.map((source) => (
              <a
                key={source.href}
                className="flex items-center justify-between gap-6 py-5 text-sm hover:underline"
                href={source.href}
                target="_blank"
                rel="noreferrer"
              >
                {source.title}
                <ArrowUpRight aria-hidden className="size-4 shrink-0" />
              </a>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}

function ModelProfileExamples({
  examples,
  locale,
  profile,
  ui,
}: {
  examples: readonly ModelProfileExample[];
  locale: MarketingLocale;
  profile: ModelProfile;
  ui: (typeof modelProfileUi)[MarketingLocale];
}) {
  return (
    <section aria-label={ui.examples}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h2 className="font-serif text-3xl">{ui.examples}</h2>
        <a
          className="inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-3 text-sm text-background focus-visible:outline-2 focus-visible:outline-offset-4"
          href={buildLaunchIntentUrl({ modelId: profile.modelIds[0] })}
        >
          {ui.try}
          <ArrowUpRight aria-hidden className="size-4" />
        </a>
      </div>
      <div
        className={`grid gap-6 ${examples.length > 1 ? "md:grid-cols-2" : ""} ${examples.length === 3 ? "lg:grid-cols-3" : ""}`}
      >
        {examples.map((example, index) => (
          <figure className="min-w-0" key={example.id}>
            <div
              className={`overflow-hidden rounded-2xl bg-muted ${example.beforeSrc ? "grid grid-cols-2 gap-3" : ""}`}
            >
              {example.beforeSrc && (
                <div>
                  <p className="px-3 py-2 text-xs text-muted-foreground">{ui.before}</p>
                  <CdnImage
                    className="w-full object-contain"
                    alt={`${example.title[locale]} · ${ui.before}`}
                    src={example.beforeSrc}
                    width={marketingAssets[example.beforeSrc]?.width}
                    height={marketingAssets[example.beforeSrc]?.height}
                    loading="lazy"
                  />
                </div>
              )}
              {example.kind === "video" ? (
                <video
                  className="aspect-video w-full object-contain"
                  controls
                  muted
                  playsInline
                  preload="none"
                  poster={marketingAssetUrl(example.poster ?? "")}
                  src={marketingAssetUrl(example.src)}
                  aria-label={example.title[locale]}
                />
              ) : (
                <div>
                  {example.beforeSrc && (
                    <p className="px-3 py-2 text-xs text-muted-foreground">{ui.after}</p>
                  )}
                  <CdnImage
                    className="w-full object-contain"
                    style={{ aspectRatio: example.aspectRatio.replace(":", " / ") }}
                    alt={example.title[locale]}
                    src={example.src}
                    width={marketingAssets[example.src]?.width}
                    height={marketingAssets[example.src]?.height}
                    loading={index === 0 ? "eager" : "lazy"}
                  />
                </div>
              )}
            </div>
            <figcaption className="pt-4">
              <p className="text-xs text-muted-foreground">
                {ui.generated} ·{" "}
                {models[example.modelId as keyof typeof models]?.name ?? example.modelId}
              </p>
              <h3 className="mt-2 font-medium text-lg">{example.title[locale]}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-6">
                {example.observation[locale]}
              </p>
              {example.kind === "video" && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {example.duration}s · {example.resolution} ·{" "}
                  {example.hasAudio ? ui.audio : ui.silent}
                </p>
              )}
              <details className="mt-3 border-border border-t pt-3 text-sm">
                <summary className="cursor-pointer text-muted-foreground">{ui.prompt}</summary>
                <p className="mt-3 leading-6" lang="en">
                  {example.prompt}
                </p>
                <a
                  className="mt-3 inline-flex items-center gap-2 underline underline-offset-4"
                  href={buildLaunchIntentUrl({
                    modelId: example.modelId,
                    prompt: example.beforeSrc ? undefined : example.prompt,
                    params: {
                      aspectRatio: example.aspectRatio,
                      imageSize: example.imageSize,
                      duration: example.duration,
                      resolution: getVideoRequestResolution(
                        VIDEO_MODEL_REGISTRY[example.modelId as VideoModel],
                        example.resolution as VideoResolution | undefined,
                      ),
                    },
                  })}
                >
                  {example.beforeSrc ? ui.editInCanvas : ui.try}
                  <ArrowUpRight aria-hidden className="size-4" />
                </a>
              </details>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-6 max-w-3xl text-xs leading-5 text-muted-foreground">{ui.examplesBody}</p>
    </section>
  );
}
