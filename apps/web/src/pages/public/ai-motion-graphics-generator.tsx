import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import {
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { ROUTES } from "@/lib/routes";
import {
  MotionGraphicsDemo,
  MotionGraphicsStyles,
  motionGraphicsDemoVariants,
} from "../../../marketing/components/marketing/MotionGraphicsStage";
import {
  getMotionGraphicsCopy,
  motionGraphicsPageLocales,
  motionGraphicsPrimaryPath,
  motionGraphicsSecondaryPath,
} from "../../../marketing/data/locales/ai-motion-graphics";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const copy = getMotionGraphicsCopy(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    availableLocales: motionGraphicsPageLocales,
    canonicalPath: "/ai-motion-graphics-generator",
    description: copy.description,
    title: copy.title,
  })(args);
};

export default function AiMotionGraphicsGeneratorPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = getMotionGraphicsCopy(locale);
  const canonical = getLocalizedCanonical("/ai-motion-graphics-generator", pathname);
  const faqJsonLd = createFaqJsonLd(copy.faqs.map(([question, answer]) => ({ question, answer })));
  const howToJsonLd = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: copy.h1,
    description: copy.description,
    url: canonical,
    step: copy.steps.map((step, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      name: step.title,
      text: step.body,
    })),
  };
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-[80rem] px-5 pt-6 pb-12 md:px-8 md:pt-8"
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(howToJsonLd).replaceAll("<", "\\u003c"),
          }}
          type="application/ld+json"
        />
        <MotionGraphicsStyles />
        <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-[0.16em] text-muted-foreground">
              {copy.eyebrow}
            </p>
            <h1 className="mt-3 max-w-4xl font-serif text-4xl font-semibold leading-[1.02] tracking-[-0.04em] md:text-5xl">
              {copy.h1}
            </h1>
            <p className="mt-3 max-w-2xl text-muted-foreground">{copy.lede}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <a
              className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
              data-testid="motion-primary"
              href={getLocalizedPublicPath(motionGraphicsPrimaryPath(locale), locale)}
            >
              {copy.primaryCta}
            </a>
            <a
              className="inline-flex h-11 items-center justify-center rounded-full border border-border px-5 text-sm"
              data-testid="motion-secondary"
              href={getLocalizedPublicPath(motionGraphicsSecondaryPath(locale), locale)}
            >
              {copy.secondaryCta}
            </a>
          </div>
        </section>
        <div className="mt-6 grid gap-6 md:grid-cols-3" data-testid="motion-graphics-demos">
          {copy.demos.map((demo, index) => (
            <MotionGraphicsDemo
              caption={demo.caption}
              key={demo.title}
              kicker={demo.kicker}
              title={demo.title}
              variant={motionGraphicsDemoVariants[index] ?? "kinetic"}
              word={copy.word}
            />
          ))}
        </div>
        <section className="mt-12 border-t border-border pt-10">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.stepsTitle}</h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {copy.steps.map((step, index) => (
              <li key={step.title}>
                <p className="font-serif text-3xl text-muted-foreground">{index + 1}</p>
                <h3 className="mt-2 font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="mt-12 grid gap-4 border-t border-border pt-8 md:grid-cols-3">
          <h2 className="sr-only">{copy.limitsTitle}</h2>
          {copy.limits.map((limit) => (
            <p className="text-sm leading-6 text-muted-foreground" key={limit}>
              {limit}
            </p>
          ))}
          <p
            className="text-sm leading-6 text-muted-foreground md:col-span-3"
            data-claim="boundary"
          >
            {copy.boundary}
          </p>
        </section>
        <div className="mt-6 flex flex-wrap gap-3 text-sm">
          <a className="rounded-full border border-border px-4 py-2" href={ROUTES.HOME}>
            {copy.canvasCta}
          </a>
          <a
            className="rounded-full border border-border px-4 py-2"
            href={getLocalizedPublicPath("/pricing?tab=subscription", locale)}
          >
            {copy.plansCta}
          </a>
        </div>
        <section className="mt-16 border-t border-border pt-10" id="faq">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.faqTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {copy.faqs.map(([question, answer]) => (
              <article key={question}>
                <h3 className="font-semibold">{question}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{answer}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="mt-16 border-t border-border pt-8" data-testid="related-models">
          <h2 className="font-serif text-2xl">{copy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {copy.related.map(([label, href]) => (
              <a href={getLocalizedPublicPath(href, locale)} key={href}>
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
