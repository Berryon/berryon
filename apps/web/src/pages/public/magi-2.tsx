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
import { getMagi2Copy } from "../../../marketing/data/locales/magi-2";
import {
  magi2CanvasModelId,
  magi2OfficialExamples,
  magi2Route,
  magi2Sources,
} from "../../../marketing/data/magi-2";
import { buildLaunchIntentUrl } from "../../../marketing/lib/launch-intent";
import { createBreadcrumbJsonLd } from "../../../marketing/lib/page-meta";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const copy = getMagi2Copy(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    canonicalPath: magi2Route,
    description: copy.description,
    title: copy.title,
  })(args);
};

export default function Magi2Page() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = getMagi2Copy(locale);
  const canonical = getLocalizedCanonical(magi2Route, pathname);
  const plansHref = getLocalizedPublicPath("/pricing?tab=credits", locale);
  const canvasHref = buildLaunchIntentUrl({
    modelId: magi2CanvasModelId,
    prompt: copy.brandPrompt,
    params: { aspectRatio: "16:9", duration: 5, resolution: "1080p" },
  });
  const schema = [
    createBreadcrumbJsonLd([{ name: "MAGI-2", path: magi2Route }], locale),
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: copy.h1,
      description: copy.description,
      url: canonical,
      citation: magi2Sources.map((source, index) => ({
        "@type": "CreativeWork",
        name: copy.sources[index],
        url: source.href,
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: copy.faqs.map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main className="mx-auto max-w-352 px-4 pt-8 pb-16 md:px-6" id="main-content" tabIndex={-1}>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />
        <p className="font-bold text-muted-foreground text-xs tracking-[0.16em]">{copy.eyebrow}</p>
        <h1 className="mt-3 font-serif text-5xl tracking-tight">{copy.h1}</h1>
        <p className="mt-3 text-muted-foreground text-sm">{copy.facts}</p>
        <p className="mt-5 max-w-3xl text-muted-foreground leading-7">{copy.lede}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            className="inline-flex h-11 items-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
            href={canvasHref}
          >
            {copy.canvasCta}
          </a>
          <a
            className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm"
            href="#model-generator"
          >
            {copy.onPageCta}
          </a>
          <a
            className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm"
            href={plansHref}
          >
            {copy.plansCta}
          </a>
        </div>

        <section className="mt-12" data-testid="magi-2-official-examples">
          <h2 className="font-serif text-3xl">{copy.officialTitle}</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
            {copy.officialBody}
          </p>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            {magi2OfficialExamples.map((example) => (
              <figure key={example.id}>
                <video
                  aria-label={example.title}
                  className="aspect-video w-full rounded-xl bg-muted object-contain"
                  controls
                  muted
                  playsInline
                  poster={example.poster}
                  preload="none"
                  src={example.src}
                />
                <figcaption className="mt-3 text-muted-foreground text-sm leading-6">
                  <p>{example.title}</p>
                  <p className="mt-1">{copy.officialAttribution}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <PublicModelGenerator
          className="mt-16 scroll-mt-28"
          initialPrompt={copy.brandPrompt}
          kind="video"
          locale={locale}
          magi2Copy={copy.generator}
          modelIds={["magi-2"]}
          slug="magi-2"
          title={copy.generator.generatorTitle}
        />

        <section className="mt-16 border-border border-t pt-10">
          <h2 className="font-serif text-3xl">{copy.limitsTitle}</h2>
          <ul className="mt-5 max-w-3xl space-y-3 text-muted-foreground text-sm leading-6">
            {copy.limits.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="mt-16 border-border border-t pt-10" id="faq">
          <h2 className="font-serif text-3xl">{copy.faqTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {copy.faqs.map(([question, answer]) => (
              <article key={question}>
                <h3 className="font-semibold">{question}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16 border-border border-t pt-8">
          <h2 className="font-serif text-2xl">{copy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {copy.related.map(([label, href]) => (
              <a href={getLocalizedPublicPath(href, locale)} key={href}>
                {label}
              </a>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="font-serif text-2xl">{copy.sourcesTitle}</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {magi2Sources.map((source, index) => (
              <li key={source.href}>
                <a className="underline underline-offset-4" href={source.href} rel="noreferrer">
                  {copy.sources[index]}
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
