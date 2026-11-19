import type { VideoAspectRatio, VideoResolution } from "@repo/shared";
import { useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { getLocalizedCanonical, getPublicLocale } from "@/lib/public-locale";
import { getVideoIntentCopy } from "../../data/locales/video-intent-pages";
import {
  getVideoIntentPage,
  type VideoIntentClip,
  type VideoIntentPageId,
  videoIntentDefaultClip,
} from "../../data/video-intent-pages";
import { getLocalizedPath } from "../../lib/i18n";
import { buildLaunchIntentUrl } from "../../lib/launch-intent";
import { marketingAssetUrl } from "../../lib/marketing-assets";
import { createFaqJsonLd } from "../../lib/page-meta";
import { MarketingVideoGenerator } from "./MarketingVideoGenerator";

export function VideoIntentLander({ pageId }: { pageId: VideoIntentPageId }) {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const page = getVideoIntentPage(pageId);
  const copy = getVideoIntentCopy(pageId, locale);
  const hero = videoIntentDefaultClip(page);
  const rest = page.clips.slice(1);
  const canonical = getLocalizedCanonical(page.route, pathname);
  const canvasHref = buildLaunchIntentUrl({
    modelId: hero.modelId,
    prompt: hero.prompt,
    params: {
      aspectRatio: hero.aspectRatio,
      duration: hero.duration,
      ...(hero.resolution ? { resolution: hero.resolution } : {}),
    },
  });
  const faqJsonLd = createFaqJsonLd(copy.faqs.map(([question, answer]) => ({ question, answer })));

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-6xl px-5 pt-8 pb-16 md:px-8"
        data-testid={page.slug}
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />
        <section className="max-w-3xl">
          <p className="font-bold text-muted-foreground text-xs tracking-[0.16em]">
            {copy.eyebrow}
          </p>
          <h1 className="mt-3 font-serif text-4xl leading-[1.05] tracking-tight md:text-6xl">
            {copy.h1}
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-muted-foreground leading-7">{copy.lede}</p>
          <p className="mt-3 text-muted-foreground text-sm">{copy.facts}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              className="inline-flex h-11 items-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
              href="#model-generator"
            >
              {copy.generateCta}
            </a>
            <a
              className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm"
              href={canvasHref}
            >
              {copy.canvasCta}
            </a>
            <a
              className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm"
              href={getLocalizedPath("/pricing?tab=credits", locale)}
            >
              {copy.creditsCta}
            </a>
          </div>
        </section>

        <section className="mt-8" data-testid={`${page.slug}-gallery`}>
          <h2 className="sr-only">{copy.galleryTitle}</h2>
          <ClipVideo clip={hero} copy={copy.clips[hero.id]} eager />
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {rest.map((clip) => (
              <ClipVideo clip={clip} copy={copy.clips[clip.id]} key={clip.id} />
            ))}
          </div>
        </section>

        <MarketingVideoGenerator
          className="mt-10 scroll-mt-28"
          initialAspectRatio={page.formDefault?.aspectRatio ?? hero.aspectRatio}
          initialDuration={page.formDefault?.duration ?? hero.duration}
          initialPrompt={page.formDefault?.prompt ?? hero.prompt}
          initialResolution={
            (page.formDefault?.resolution ?? hero.resolution) as VideoResolution | undefined
          }
          locale={locale}
          modelIds={page.modelIds}
          promptPresets={[
            ...(page.formDefault
              ? [
                  {
                    id: page.formDefault.id,
                    title: copy.clips[page.formDefault.id]?.title ?? page.formDefault.id,
                    prompt: page.formDefault.prompt,
                    modelId: page.formDefault.modelId,
                    duration: page.formDefault.duration,
                    aspectRatio: page.formDefault.aspectRatio,
                    resolution: page.formDefault.resolution,
                  },
                ]
              : []),
            ...page.clips.map((clip) => ({
              id: clip.id,
              title: copy.clips[clip.id]?.title ?? clip.id,
              prompt: clip.prompt,
              modelId: clip.modelId,
              duration: clip.duration,
              aspectRatio: clip.aspectRatio as VideoAspectRatio,
              resolution: clip.resolution,
              preview: {
                alt: copy.clips[clip.id]?.alt ?? clip.id,
                poster: clip.poster,
                src: clip.src,
              },
            })),
          ]}
          slug={page.slug}
          title={copy.generatorTitle}
        />
        <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
          {copy.generatorNote}
        </p>

        <section className="mt-12 grid gap-6 border-border border-t pt-8 md:grid-cols-3">
          <h2 className="sr-only">{copy.limitsTitle}</h2>
          {copy.limits.map((limit) => (
            <p className="text-muted-foreground text-sm leading-6" key={limit}>
              {limit}
            </p>
          ))}
        </section>

        <section className="mt-12 border-border border-t pt-8" id="faq">
          <h2 className="font-serif text-3xl">{copy.faqTitle}</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {copy.faqs.map(([question, answer]) => (
              <article key={question}>
                <h3 className="font-semibold">{question}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-12 border-border border-t pt-8" data-testid="related-models">
          <h2 className="font-serif text-2xl">{copy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {copy.related.map(([label, href]) => (
              <a href={getLocalizedPath(href, locale)} key={href}>
                {label}
              </a>
            ))}
          </div>
        </section>
        <p className="sr-only">{canonical}</p>
      </main>
      <PublicFooter />
    </div>
  );
}

function ClipVideo({
  clip,
  copy,
  eager = false,
}: {
  clip: VideoIntentClip;
  copy: { title: string; alt: string; caption: string } | undefined;
  eager?: boolean;
}) {
  const meta = [clip.modelId, `${clip.duration}s`, clip.resolution, clip.aspectRatio]
    .filter(Boolean)
    .join(" · ");
  return (
    <figure className="min-w-0">
      <video
        aria-label={copy?.alt ?? clip.id}
        className="aspect-video w-full rounded-xl bg-muted object-cover"
        controls
        muted
        playsInline
        poster={clip.poster ? marketingAssetUrl(clip.poster) : undefined}
        preload={eager ? "metadata" : "none"}
        src={marketingAssetUrl(clip.src)}
      />
      <figcaption className="mt-2 text-sm leading-6">
        <p className="font-medium">{copy?.title}</p>
        <p className="text-muted-foreground">{copy?.caption}</p>
        <p className="sr-only">{meta}</p>
      </figcaption>
    </figure>
  );
}
