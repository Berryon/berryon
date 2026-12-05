import { quoteVideoCredits } from "@repo/shared";
import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import {
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingVideoGenerator } from "../../../marketing/components/marketing/MarketingVideoGenerator";
import {
  getSeedance25FlashCopy,
  seedance25FlashPageLocales,
} from "../../../marketing/data/locales/seedance-2-5-flash";
import {
  seedance25FlashDefaults,
  seedance25FlashModelId,
  seedance25FlashRoute,
  seedance25FlashStarterPrompt,
} from "../../../marketing/data/seedance-2-5-flash";

const API_REFERENCE =
  "https://docs.apimart.ai/en/api-reference/videos/seedance-2-5-flash/generation";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const copy = getSeedance25FlashCopy(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    availableLocales: seedance25FlashPageLocales,
    canonicalPath: seedance25FlashRoute,
    title: copy.title,
    description: copy.description,
  })(args);
};

export default function Seedance25FlashPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = getSeedance25FlashCopy(locale);
  const canonical = getLocalizedCanonical(seedance25FlashRoute, pathname);
  const defaultCredits = quoteVideoCredits({
    modelId: seedance25FlashModelId,
    duration: seedance25FlashDefaults.duration,
    resolution: seedance25FlashDefaults.resolution,
  }).finalCredits;
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-352 px-4 pt-6 pb-12 md:px-6 md:pt-8"
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "SoftwareApplication",
              name: "Seedance 2.5 Flash",
              description: copy.description,
              url: canonical,
              applicationCategory: "DesignApplication",
              operatingSystem: "Web",
              potentialAction: {
                "@type": "CreateAction",
                target: { "@type": "EntryPoint", urlTemplate: `${canonical}#model-generator` },
              },
            }),
          }}
          type="application/ld+json"
        />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: copy.faqs.map(([question, answer]) => ({
                "@type": "Question",
                name: question,
                acceptedAnswer: { "@type": "Answer", text: answer },
              })),
            }),
          }}
          type="application/ld+json"
        />
        <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-[0.16em] text-muted-foreground">
              {copy.eyebrow}
            </p>
            <h1 className="mt-3 max-w-4xl font-serif text-4xl font-semibold leading-[1.02] tracking-[-0.04em] md:text-5xl">
              {copy.h1}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">{copy.facts}</p>
          </div>
          <a
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
            href="#model-generator"
          >
            {copy.tryCta}
          </a>
        </section>
        <MarketingVideoGenerator
          className="mx-auto mt-6 mb-4 w-full scroll-mt-28"
          generateAudio={seedance25FlashDefaults.audio}
          initialAspectRatio={seedance25FlashDefaults.aspectRatio}
          initialDuration={seedance25FlashDefaults.duration}
          initialPrompt={seedance25FlashStarterPrompt}
          initialResolution={seedance25FlashDefaults.resolution}
          locale={locale}
          modelIds={[seedance25FlashModelId]}
          showAudioToggle
          slug="seedance-2-5-flash"
        />
        <section className="mt-8 max-w-3xl">
          <p className="leading-7 text-muted-foreground">{copy.intro}</p>
          <p
            className="mt-3 text-sm leading-7 text-muted-foreground"
            data-testid="seedance-flash-grant"
          >
            {copy.grantNote.replaceAll("{credits}", String(defaultCredits))}
          </p>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">
            <a
              className="underline underline-offset-4"
              href={getLocalizedPublicPath("/seedance-2-5", locale)}
            >
              {copy.fullTier}
            </a>
          </p>
        </section>
        <section className="mt-12 grid gap-12 border-t border-border pt-10 md:grid-cols-3">
          <div className="md:col-span-2">
            <p className="text-xs font-bold tracking-[0.16em] text-muted-foreground">
              {copy.workflowLabel}
            </p>
            <h2 className="mt-3 font-serif text-3xl md:text-4xl">{copy.workflowTitle}</h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {copy.workflowSteps.map(([title, body]) => (
                <div key={title}>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
                </div>
              ))}
            </div>
            <h2 className="mt-14 font-serif text-3xl">{copy.productionTitle}</h2>
            <p className="mt-4 leading-7 text-muted-foreground">{copy.productionBody}</p>
            <a
              className="mt-6 inline-flex rounded-full border border-border px-4 py-2 text-sm"
              href={API_REFERENCE}
              rel="noreferrer"
              target="_blank"
            >
              {copy.source}
            </a>
          </div>
          <div>
            <h2 className="font-serif text-3xl">{copy.limitsTitle}</h2>
            <ul className="mt-5 space-y-3 text-sm leading-6 text-muted-foreground">
              {copy.limits.map((limit) => (
                <li key={limit}>• {limit}</li>
              ))}
            </ul>
          </div>
        </section>
        <section className="mt-20 border-t border-border pt-12" id="faq">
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
                {label} →
              </a>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
