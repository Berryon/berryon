import { ArrowDown, ArrowUpRight } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import type { MetaFunction } from "react-router";
import { useLocation, useNavigate } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { HomePricingSummary } from "@/components/public/home-pricing-summary";
import { HomeToolDiscovery } from "@/components/public/home-tool-discovery";
import { LiquidMetalAppLink } from "@/components/public/liquid-metal-app-link";
import { ReleaseCampaignTeaser } from "@/components/public/release-campaign-teaser";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { authClient } from "@/lib/auth-client";
import { shouldRedirectSignedInMarketingHome } from "@/lib/home-redirect";
import {
  createPublicLocaleLinks,
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { getDefaultSocialImageMeta } from "@/lib/public-social-meta";
import { ROUTES } from "@/lib/routes";
import { captureException } from "@/lib/sentry";
import { HomeCanvasShowcase } from "../../../marketing/components/marketing/HomeCanvasShowcase";
import { HomeHeroCanvasStage } from "../../../marketing/components/marketing/HomeHeroCanvasStage";
import { ShaderAtmosphere } from "../../../marketing/components/marketing/ShaderAtmosphere";
import { commonCopy } from "../../../marketing/data/locales/common";
import { homeCanvasShowcaseCopy } from "../../../marketing/data/locales/home-canvas-showcase";
import { homeStudioStoryCopy } from "../../../marketing/data/locales/home-studio-story";
import { listingSocialDescription } from "../../../marketing/data/locales/listing-meta";
import { pageCopy } from "../../../marketing/data/locales/pages";
import { encodeLaunchIntent } from "../../../marketing/lib/launch-intent";
import { SITE_BASE_URL as SITE_URL } from "../../../marketing/lib/routes";
import "./home.css";

const homeModels = [
  { id: "gpt-image-2.6-flare", name: "GPT Image 2.6 Flare" },
  { id: "gpt-image-2.5-flare", name: "GPT Image 2.5" },
  { id: "gpt-image-2", name: "GPT Image 2" },
  { id: "nano-banana-2", name: "Nano Banana 2" },
  { id: "seedream-5-pro", name: "Seedream 5 Pro" },
  { id: "flux-2-pro", name: "Flux 2 Pro" },
  { id: "midjourney-v8.2", name: "Midjourney 8.2" },
] as const;

const studioLaunchIntent = encodeLaunchIntent({
  modelId: "gpt-image-2.6-flare",
  prompt:
    "Minimalist industrial over-ear headphones with CNC brushed silver aluminum squircle earcups, transparent polycarbonate oval acoustic chamber, knurled metal volume wheel, and a single tiny vermilion indicator dot under crisp obsidian rim light.",
  source: "marketing",
});

const studioLaunchHref = `/app?intent=${studioLaunchIntent}`;

export const handle = { indexable: true };
export const meta: MetaFunction = ({ location }) => {
  const locale = getPublicLocale(location.pathname);
  const copy = pageCopy[locale].home;
  const socialDescription = listingSocialDescription(copy.seo);
  const canonical = getLocalizedCanonical("/", location.pathname);
  return [
    { title: copy.seo.title },
    { name: "description", content: copy.seo.description },
    { property: "og:title", content: copy.seo.title },
    { property: "og:description", content: socialDescription },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "Berryon" },
    { property: "og:url", content: canonical },
    ...getDefaultSocialImageMeta(locale),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: copy.seo.title },
    { name: "twitter:description", content: socialDescription },
    ...createPublicLocaleLinks("/", location.pathname),
  ];
};

function ModelMarquee({ label, eyebrow }: { label: string; eyebrow: string }) {
  const [resolveIcon, setResolveIcon] = useState<typeof import("@/lib/model-icons").getModelIcon>();
  useEffect(() => {
    void import("@/lib/model-icons")
      .then(({ getModelIcon }) => setResolveIcon(() => getModelIcon))
      .catch((error) => captureException(error, { tags: { component: "ModelMarquee" } }));
  }, []);

  return (
    <section
      aria-label={label}
      className="mx-auto w-full max-w-[90rem] px-4 pt-6 pb-8 md:px-6 md:pt-8 md:pb-12"
    >
      <p className="text-center text-sm font-medium text-muted-foreground">{eyebrow}</p>
      <div
        className="home-model-marquee mt-4 w-full"
        data-testid="home-model-marquee"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users must be able to focus and scroll the model list.
        tabIndex={0}
      >
        {/* biome-ignore lint/a11y/noRedundantRoles: Safari removes list semantics when CSS resets list markers. */}
        <ul className="home-model-marquee-group" role="list">
          {homeModels.map(({ id, name }) => {
            const Icon = resolveIcon?.(id).Mono;
            return (
              <li className="home-model-marquee-item" key={id}>
                <span aria-hidden="true" className="h-6 w-6 shrink-0">
                  {Icon ? <Icon className="h-6 w-6" /> : null}
                </span>
                <span>{name}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function HomeHero({ locale }: { locale: ReturnType<typeof getPublicLocale> }) {
  const proofCopy = pageCopy[locale].home.hero;

  return (
    <section
      className="relative overflow-hidden px-4 pt-12 pb-10 md:px-6 md:pt-16 md:pb-14"
      data-testid="home-hero"
    >
      {/* Luminous silky WebGL shader backdrop blended into paper */}
      <ShaderAtmosphere variant="hero-light" className="opacity-85" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#f7f6f4] to-transparent"
      />

      <div className="relative z-10 mx-auto max-w-[56rem] text-center">
        <p className="text-sm font-medium text-marketing-accent-strong">{proofCopy.proofEyebrow}</p>
        <h1 className="home-display-heading mt-4 text-balance text-4xl leading-[1.1] text-foreground sm:text-5xl md:text-[3.5rem]">
          {proofCopy.proofTitle}
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-pretty text-base leading-7 text-muted-foreground md:text-lg">
          {proofCopy.proofEntryHint}
        </p>
        <div className="flex flex-col items-center justify-center gap-3">
          <LiquidMetalAppLink label={commonCopy[locale].nav.openCanvas} />
          <a
            href="#studio-story"
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>{proofCopy.proofScrollHint}</span>
            <ArrowDown aria-hidden className="size-3.5" />
          </a>
        </div>
      </div>

      <ReleaseCampaignTeaser locale={locale} />

      {/* Widescreen Live DOM Canvas Preview Stage */}
      <HomeHeroCanvasStage locale={locale} />
    </section>
  );
}

function HomeClosingCta({ locale }: { locale: ReturnType<typeof getPublicLocale> }) {
  const copy = homeCanvasShowcaseCopy[locale].closingCta;

  return (
    <section
      aria-labelledby="home-closing-cta-title"
      className="mx-auto w-full max-w-[84rem] px-4 pt-4 pb-20 md:px-6 lg:pb-24"
    >
      <div className="relative overflow-hidden rounded-[2rem] border border-black/14 bg-[#08090d] px-6 py-16 text-center text-zinc-100 shadow-[0_32px_90px_-34px_rgba(16,14,10,0.45)] sm:px-12 md:py-24">
        <ShaderAtmosphere variant="closing-dark" className="opacity-85" />
        <div className="relative z-10 mx-auto max-w-2xl">
          <p className="text-sm font-medium text-[hsl(var(--marketing-accent-stage-soft))]">
            {copy.eyebrow}
          </p>
          <h2
            id="home-closing-cta-title"
            className="home-display-heading mt-4 text-balance text-3xl leading-[1.15] text-white sm:text-4xl md:text-5xl"
          >
            {copy.title}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-pretty text-sm leading-7 text-zinc-300 sm:text-base">
            {copy.subtitle}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href={studioLaunchHref}
              className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-7 text-sm font-semibold text-zinc-950 transition-opacity hover:opacity-90"
            >
              <span>{copy.primaryCta}</span>
              <ArrowUpRight aria-hidden className="size-4" />
            </a>
            <a
              href={getLocalizedPublicPath("/pricing", locale)}
              className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 bg-white/6 px-6 text-sm font-medium text-zinc-100 backdrop-blur-md transition-colors hover:bg-white/12"
            >
              {copy.secondaryCta}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function HomeRoute() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  // Use authClient.useSession() directly so local VITE_DEV_MOCK_SESSION never
  // bounces developers or visual verification off the public marketing homepage.
  const { data: realSession, isPending: isSessionPending } = authClient.useSession();
  const locale = getPublicLocale(pathname);
  const copy = pageCopy[locale].home;
  const storyCopy = homeStudioStoryCopy[locale];
  const showcaseCopy = homeCanvasShowcaseCopy[locale];

  useEffect(() => {
    if (
      shouldRedirectSignedInMarketingHome({
        hasRealSession: Boolean(realSession),
        isPending: isSessionPending,
        search,
      })
    ) {
      navigate(ROUTES.HOME, { replace: true });
    }
  }, [isSessionPending, navigate, realSession, search]);
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "Berryon",
        url: SITE_URL,
      },
      {
        "@type": "WebSite",
        description: copy.seo.description,
        name: "Berryon",
        url: getLocalizedCanonical("/", pathname),
      },
      {
        "@type": "FAQPage",
        mainEntity: copy.faqs.map((faq) => ({
          "@type": "Question",
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
          name: faq.question,
        })),
      },
    ],
  };

  return (
    <div className="min-h-screen text-foreground">
      <div aria-hidden="true" className="home-scroll-progress" />
      <PublicHeader />
      <main id="main-content" tabIndex={-1} className="marketing-accent-glow">
        <HomeHero locale={locale} />
        <ModelMarquee eyebrow={showcaseCopy.modelsEyebrow} label={copy.hero.availableModels} />
        <HomeCanvasShowcase locale={locale} />
        <HomeToolDiscovery locale={locale} />
        <HomePricingSummary locale={locale} />
        <section className="mx-auto w-full max-w-4xl px-4 py-16 md:px-6 md:py-22">
          <p className="text-sm font-medium text-marketing-accent-strong">{storyCopy.faqEyebrow}</p>
          <h2 className="home-display-heading mt-2 text-3xl md:text-4xl">{copy.faqTitle}</h2>
          <Accordion
            className="mt-8 border-y border-border"
            collapsible
            defaultValue={copy.faqs[0]?.question}
            type="single"
          >
            {copy.faqs.map((faq) => (
              <AccordionItem className="border-border" key={faq.question} value={faq.question}>
                <AccordionTrigger className="py-5 text-left text-base font-medium hover:no-underline">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="pb-5 text-sm leading-7 text-muted-foreground">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
        <HomeClosingCta locale={locale} />
      </main>
      <script
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static schema data
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        type="application/ld+json"
      />
      <PublicFooter />
    </div>
  );
}
