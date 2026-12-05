import { quoteImageCredits } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicModelGenerator } from "@/components/public/public-model-generator";
import {
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import {
  klingLongImageExamples,
  klingLongImageGuide,
  klingLongImageModelId,
  klingLongImageRoute,
  klingLongImageSources,
} from "../../../marketing/data/kling-image-4-0-long-image";
import { getKlingLongImageCopy } from "../../../marketing/data/locales/kling-image-4-0-long-image";
import type { MarketingPrompt } from "../../../marketing/data/schemas";
import { createBreadcrumbJsonLd } from "../../../marketing/lib/page-meta";

type KlingLongImageDisplayKey = "pot" | "ceramic";

const KLING_LONG_IMAGE_DISPLAY_META: Record<
  KlingLongImageDisplayKey,
  { width: number; height: number; load: () => Promise<string> }
> = {
  pot: {
    width: 800,
    height: 10912,
    load: () =>
      import("../../../marketing/data/kling-image-4-0-long-image-display-pot").then(
        (m) => m.klingLongImagePotDisplay.src,
      ),
  },
  ceramic: {
    width: 800,
    height: 4550,
    load: () =>
      import("../../../marketing/data/kling-image-4-0-long-image-display-ceramic").then(
        (m) => m.klingLongImageCeramicDisplay.src,
      ),
  },
};

export const handle = { indexable: true };

const creditRows = [
  {
    label: "ecommerce-short-1k",
    length: "short" as const,
    refs: 1,
    size: "1K" as const,
    skill: "ecommerce" as const,
  },
  {
    label: "ecommerce-medium-1k",
    length: "medium" as const,
    refs: 1,
    size: "1K" as const,
    skill: "ecommerce" as const,
  },
  {
    label: "ecommerce-long-2k",
    length: "long" as const,
    refs: 1,
    size: "2K" as const,
    skill: "ecommerce" as const,
  },
  {
    label: "webpage-1k",
    length: undefined,
    refs: 0,
    size: "1K" as const,
    skill: "webpage" as const,
  },
  {
    label: "webpage-2k",
    length: undefined,
    refs: 2,
    size: "2K" as const,
    skill: "webpage" as const,
  },
];

function creditQuote(row: (typeof creditRows)[number]) {
  return quoteImageCredits({
    imageSize: row.size,
    longImage: {
      skill: row.skill,
      ...(row.length ? { length: row.length } : {}),
    },
    modelId: klingLongImageModelId,
    numberOfImages: 1,
    referenceImageCount: row.refs,
  }).finalCredits;
}

export const meta: MetaFunction = (args) => {
  const pageCopy = getKlingLongImageCopy(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    availableLocales: ["en", "zh-CN"],
    canonicalPath: klingLongImageRoute,
    description: pageCopy.description,
    imagePath: klingLongImageExamples.potReference.src,
    title: pageCopy.title,
  })(args);
};

export default function KlingImage40LongImagePage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const pageCopy = getKlingLongImageCopy(locale);
  const canonical = getLocalizedCanonical(klingLongImageRoute, pathname);
  const prompts = generatorPrompts(pageCopy);
  const schema = [
    createBreadcrumbJsonLd(
      [{ name: "Kling Image 4.0 Long Image", path: klingLongImageRoute }],
      locale,
    ),
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: pageCopy.h1,
      description: pageCopy.description,
      url: canonical,
      citation: klingLongImageSources.map((source, index) => ({
        "@type": "CreativeWork",
        name: pageCopy.sources[index],
        url: source.href,
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: pageCopy.faqs.map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicHeader />
      <main
        className="mx-auto max-w-352 px-4 pt-10 pb-20 md:px-6"
        data-testid="kling-image-4-0-long-image"
        id="main-content"
        tabIndex={-1}
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />
        <section className="mx-auto grid max-w-5xl items-start gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(16rem,22rem)]">
          <div>
            <p className="font-medium text-muted-foreground text-xs tracking-[0.16em]">
              {pageCopy.eyebrow}
            </p>
            <h1 className="mt-4 max-w-xl font-serif text-4xl leading-tight tracking-tight md:text-5xl">
              {pageCopy.h1}
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8">{pageCopy.lede}</p>
            <p className="mt-4 text-muted-foreground text-sm">{pageCopy.facts}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a
                className="inline-flex h-11 items-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
                href="#model-generator"
              >
                {pageCopy.tryCta}
              </a>
              <a
                className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm"
                href="#examples"
              >
                {pageCopy.examplesCta}
              </a>
            </div>
          </div>
          <figure>
            <img // cdn-image-ok: official Kling guide still, not an R2 URL
              alt={pageCopy.heroAlt}
              className="max-h-[28rem] w-full rounded-xl bg-muted object-contain"
              height={klingLongImageExamples.potReference.height}
              src={klingLongImageExamples.potReference.src}
              width={klingLongImageExamples.potReference.width}
            />
            <figcaption className="mt-3 text-muted-foreground text-sm leading-6">
              <p>{pageCopy.heroCaption}</p>
              <p className="mt-1">{pageCopy.stillNote}</p>
            </figcaption>
          </figure>
        </section>

        <section className="mx-auto mt-20 max-w-5xl border-border border-t pt-12" id="examples">
          <h2 className="font-serif text-3xl">{pageCopy.examplesTitle}</h2>
          <div className="mt-12 grid gap-16">
            <Example
              alt={pageCopy.productAlt}
              body={pageCopy.productBody}
              caption={pageCopy.productCaption}
              cropLabel={pageCopy.cropLabel}
              displayKey="pot"
              fullLabel={pageCopy.fullLabel}
              guideLabel={pageCopy.guideLink}
              note={pageCopy.stillNote}
              originalHref={klingLongImageExamples.pot.src}
              originalLabel={pageCopy.originalLink}
              title={pageCopy.productTitle}
            />
            <Example
              alt={pageCopy.webpageAlt}
              body={pageCopy.webpageBody}
              caption={pageCopy.webpageCaption}
              cropLabel={pageCopy.cropLabel}
              displayKey="ceramic"
              fullLabel={pageCopy.fullLabel}
              guideLabel={pageCopy.guideLink}
              note={pageCopy.stillNote}
              originalHref={klingLongImageExamples.ceramic.src}
              originalLabel={pageCopy.originalLink}
              title={pageCopy.webpageTitle}
            />
          </div>
        </section>

        <PublicModelGenerator
          kind="image"
          locale={locale}
          modelId={klingLongImageModelId}
          page={{
            modelId: klingLongImageModelId,
            route: klingLongImageRoute,
            slug: "kling-image-4-0-long-image",
            title: pageCopy.generatorTitle,
          }}
          prompts={prompts}
          supportedAspectRatios={["1:1"]}
        />

        <section className="mx-auto max-w-3xl px-1">
          <h2 className="font-serif text-3xl">{pageCopy.creditsTitle}</h2>
          <p className="mt-3 text-muted-foreground text-sm leading-6">{pageCopy.creditsBody}</p>
          <table className="mt-6 w-full text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                {pageCopy.creditsHeaders.map((header) => (
                  <th className="border-border border-b py-2 font-medium" key={header}>
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {creditRows.map((row, index) => (
                <tr key={row.label}>
                  <td className="border-border border-b py-3">{pageCopy.creditLabels[index]}</td>
                  <td className="border-border border-b py-3">{row.refs}</td>
                  <td className="border-border border-b py-3">{creditQuote(row)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="mx-auto mt-16 max-w-3xl">
          <h2 className="font-serif text-3xl">{pageCopy.howTitle}</h2>
          <div className="mt-6 grid gap-4">
            {pageCopy.how.map((item) => (
              <p className="text-muted-foreground leading-7" key={item}>
                {item}
              </p>
            ))}
          </div>
        </section>

        <section className="mx-auto mt-16 max-w-3xl border-border border-t pt-10" id="faq">
          <h2 className="font-serif text-3xl">{pageCopy.faqTitle}</h2>
          <div className="mt-8 grid gap-8">
            {pageCopy.faqs.map(([question, answer]) => (
              <article key={question}>
                <h3 className="font-medium">{question}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto mt-16 max-w-3xl border-border border-t pt-8">
          <h2 className="font-serif text-2xl">{pageCopy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {pageCopy.related.map(([label, href]) => (
              <a href={getLocalizedPublicPath(href, locale)} key={href}>
                {label}
              </a>
            ))}
          </div>
        </section>

        <section className="mx-auto mt-10 max-w-3xl">
          <h2 className="font-serif text-2xl">{pageCopy.sourcesTitle}</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {klingLongImageSources.map((source, index) => (
              <li key={source.href}>
                <a
                  className="underline underline-offset-4"
                  href={source.href}
                  rel="noreferrer"
                  target="_blank"
                >
                  {pageCopy.sources[index]}
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}

function generatorPrompts(pageCopy: ReturnType<typeof getKlingLongImageCopy>): MarketingPrompt[] {
  return [
    {
      aspectRatio: "1 / 1",
      category: ["product-photography"],
      compatibleModels: [klingLongImageModelId],
      description: pageCopy.productPromptTitle,
      featured: true,
      mediaType: "image",
      prompt: pageCopy.productPrompt,
      recommendedModel: klingLongImageModelId,
      slug: "kling-long-image-product",
      suggestedParams: { longImageLength: "medium", longImageSkill: "ecommerce" },
      thumbnail: klingLongImageExamples.potReference.src,
      title: pageCopy.productPromptTitle,
    },
    {
      aspectRatio: "1 / 1",
      category: ["ad-creative"],
      compatibleModels: [klingLongImageModelId],
      description: pageCopy.webpagePromptTitle,
      featured: false,
      mediaType: "image",
      prompt: pageCopy.webpagePrompt,
      recommendedModel: klingLongImageModelId,
      slug: "kling-long-image-webpage",
      suggestedParams: { longImageSkill: "webpage" },
      thumbnail: klingLongImageExamples.ceramic.src,
      title: pageCopy.webpagePromptTitle,
    },
  ];
}

function Example({
  alt,
  body,
  caption,
  cropLabel,
  displayKey,
  fullLabel,
  guideLabel,
  note,
  originalHref,
  originalLabel,
  title,
}: {
  alt: string;
  body: string;
  caption: string;
  cropLabel: string;
  displayKey: KlingLongImageDisplayKey;
  fullLabel: string;
  guideLabel: string;
  note: string;
  originalHref: string;
  originalLabel: string;
  title: string;
}) {
  const { width, height, load } = KLING_LONG_IMAGE_DISPLAY_META[displayKey];
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [displaySrc, setDisplaySrc] = useState<string>(originalHref);

  useEffect(() => {
    let cancelled = false;
    const triggerLoad = () => {
      void load().then((loadedSrc) => {
        if (!cancelled) setDisplaySrc(loadedSrc);
      });
    };

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      triggerLoad();
      return () => {
        cancelled = true;
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          triggerLoad();
        }
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(el);

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [load]);

  return (
    <article className="grid items-start gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(16rem,22rem)]">
      <div>
        <h3 className="font-serif text-2xl">{title}</h3>
        <p className="mt-3 text-muted-foreground leading-7">{body}</p>
        <p className="mt-4 text-muted-foreground text-sm leading-6">{caption}</p>
        <p className="mt-2 text-muted-foreground text-sm">{note}</p>
        <a
          className="mt-3 inline-flex text-sm underline underline-offset-4"
          href={klingLongImageGuide}
          rel="noreferrer"
          target="_blank"
        >
          {guideLabel}
        </a>
        <a
          className="mt-2 block text-sm underline underline-offset-4"
          href={originalHref}
          rel="noreferrer"
          target="_blank"
        >
          {originalLabel}
        </a>
      </div>
      <div ref={containerRef}>
        <p className="text-muted-foreground text-xs">{cropLabel}</p>
        <div className="mt-2 max-h-80 overflow-hidden rounded-xl border border-border bg-muted">
          <img // cdn-image-ok: official Kling guide still, not an R2 URL
            alt=""
            className="w-full"
            decoding="async"
            height={height}
            loading="lazy"
            src={displaySrc}
            width={width}
          />
        </div>
        <p className="mt-4 text-muted-foreground text-xs">{fullLabel}</p>
        <div className="mt-2 max-h-[70vh] overflow-y-auto rounded-xl border border-border bg-muted">
          <img // cdn-image-ok: official Kling guide still, not an R2 URL
            alt={alt}
            className="w-full"
            decoding="async"
            height={height}
            loading="lazy"
            src={displaySrc}
            width={width}
          />
        </div>
      </div>
    </article>
  );
}
