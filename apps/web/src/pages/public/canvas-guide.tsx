import { ArrowUpRight } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  type CanvasGuide,
  type CanvasGuideEvidence,
  type CanvasGuideSection,
  canvasGuide,
  type GuideImage,
} from "../../../marketing/data/canvas-guide";
import { canvasGuideEn } from "../../../marketing/data/canvas-guide.en";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { SITE_BASE_URL as SITE_URL } from "../../../marketing/lib/routes";

const ENGLISH_PATH = "/guides/canvas";
const CHINESE_PATH = "/zh-CN/guides/canvas";
function isChinesePath(pathname: string) {
  return pathname.replace(/\/$/, "") === CHINESE_PATH;
}

export const handle = { indexable: true };
export const meta: MetaFunction = ({ location }) => {
  const chinese = isChinesePath(location.pathname);
  const path = chinese ? CHINESE_PATH : ENGLISH_PATH;
  const guide = chinese ? canvasGuide : canvasGuideEn;
  const image = new URL(marketingAssetUrl(guide.meta.socialImage), SITE_URL).href;
  return [
    { title: guide.meta.title },
    { name: "description", content: guide.meta.description },
    { property: "og:title", content: guide.meta.title },
    { property: "og:description", content: guide.meta.description },
    { property: "og:type", content: "article" },
    { property: "og:url", content: `${SITE_URL}${path}` },
    { property: "og:image", content: image },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: image },
    { tagName: "link", rel: "canonical", href: `${SITE_URL}${path}` },
    { tagName: "link", rel: "alternate", hrefLang: "en", href: `${SITE_URL}${ENGLISH_PATH}` },
    { tagName: "link", rel: "alternate", hrefLang: "zh-CN", href: `${SITE_URL}${CHINESE_PATH}` },
  ];
};

function GuideImageButton({
  className,
  image,
  onOpen,
}: {
  className: string;
  image: GuideImage;
  onOpen: (image: GuideImage) => void;
}) {
  return (
    <button
      className="group block w-full cursor-zoom-in text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#d2dda9]"
      data-guide-image
      onClick={() => onOpen(image)}
      type="button"
    >
      <CdnImage
        alt={image.alt}
        className={className}
        decoding="async"
        height={image.height}
        loading="lazy"
        sizes={image.sizes}
        src={image.src}
        srcSet={image.srcSet}
        width={image.width}
      />
    </button>
  );
}

function GuideSection({
  evidence,
  index,
  language,
  onOpen,
  section,
}: {
  evidence: CanvasGuideEvidence;
  index: number;
  language: "en" | "zh-CN";
  onOpen: (image: GuideImage) => void;
  section: CanvasGuideSection;
}) {
  const steps = evidence.steps ?? [];
  const { t } = useTranslation("public", { lng: language });
  return (
    <section
      className={
        index % 2 === 0
          ? "scroll-mt-28 border-border border-b"
          : "scroll-mt-28 border-border border-b bg-white/[0.018]"
      }
      data-guide-section={section.id}
      id={section.id}
    >
      <div className="mx-auto w-full max-w-368 px-4 py-20 md:px-8 md:py-28">
        <div className="grid gap-8 lg:grid-cols-[minmax(13rem,0.36fr)_minmax(0,1fr)] lg:gap-20">
          <div className="flex items-start justify-between gap-4 lg:block">
            <p className="font-mono text-[0.68rem] text-[#b8c58d] uppercase tracking-[0.22em]">
              {section.number} / {section.eyebrow}
            </p>
            {section.beta ? (
              <span className="rounded-full border border-[#b8c58d]/35 px-3 py-1 font-mono text-[0.65rem] text-[#d2dda9] uppercase tracking-[0.16em]">
                Beta
              </span>
            ) : null}
          </div>
          <div>
            <h2 className="max-w-5xl text-balance font-serif text-[clamp(2.8rem,6vw,6.4rem)] leading-[0.9] tracking-[-0.045em] text-[#f2efe6]">
              {section.title}
            </h2>
            <p className="mt-7 max-w-3xl text-pretty text-base leading-8 text-muted-foreground md:text-lg">
              {section.lead}
            </p>
            <dl className="mt-10 grid gap-6 border-white/10 border-t pt-6 text-sm sm:grid-cols-2">
              <div>
                <dt className="font-mono text-[0.64rem] text-white/42 uppercase tracking-[0.18em]">
                  {t("canvasGuide.useCase")}
                </dt>
                <dd className="mt-2 max-w-md leading-6 text-white/72">{section.useCase}</dd>
              </div>
              <div>
                <dt className="font-mono text-[0.64rem] text-white/42 uppercase tracking-[0.18em]">
                  {t("canvasGuide.startingPoint")}
                </dt>
                <dd className="mt-2 max-w-md leading-6 text-white/72">{section.location}</dd>
              </div>
            </dl>
          </div>
        </div>

        {steps.length > 0 ? (
          <ol className="mt-14 space-y-6 md:mt-20 md:space-y-8" data-guide-steps>
            {steps.map((step) => (
              <li
                className="grid scroll-mt-28 overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#0b0b0d] shadow-[0_24px_80px_rgba(0,0,0,0.28)] lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.34fr)]"
                data-guide-step
                id={`${section.id}-step-${step.number}`}
                key={step.number}
              >
                <div className="relative bg-[#070708]">
                  <span className="absolute top-4 left-4 z-10 rounded-full border border-[#d2dda9]/25 bg-black/65 px-3 py-1.5 font-mono text-[0.62rem] text-[#e4ebc5] uppercase tracking-[0.14em] backdrop-blur-md">
                    {step.callout}
                  </span>
                  <GuideImageButton
                    className="aspect-video w-full object-contain transition duration-700 group-hover:scale-[1.008]"
                    image={step.image}
                    onOpen={onOpen}
                  />
                </div>
                <div className="flex flex-col justify-between border-white/10 border-t p-6 lg:border-t-0 lg:border-l lg:p-8">
                  <div>
                    <p className="font-mono text-[0.64rem] text-[#b8c58d] uppercase tracking-[0.18em]">
                      Step {step.number} / {step.eyebrow}
                    </p>
                    <h3 className="mt-4 text-balance font-serif text-3xl leading-tight text-[#f2efe6] md:text-4xl">
                      {step.title}
                    </h3>
                    <p className="mt-4 text-sm leading-7 text-white/58">{step.description}</p>
                  </div>
                  <p className="mt-8 border-white/10 border-t pt-4 text-xs leading-5 text-white/38">
                    {step.image.caption} · {t("canvasGuide.viewOriginal")}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        ) : null}

        <figure
          className={
            steps.length > 0
              ? "mt-8 overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#0b0b0d] md:mt-10"
              : "mt-14 overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#0b0b0d] md:mt-20"
          }
        >
          <span className="flex items-center gap-2 border-white/10 border-b px-5 py-4 font-mono text-[0.64rem] text-white/40 uppercase tracking-[0.15em]">
            <span className="h-2 w-2 rounded-full bg-[#b8c58d]" />
            Berryon /{" "}
            {t(steps.length > 0 ? "canvasGuide.completedCanvas" : "canvasGuide.actualCanvas")}
          </span>
          <GuideImageButton
            className="aspect-16/10 w-full bg-[#09090b] object-cover object-center transition duration-700 group-hover:scale-[1.006]"
            image={evidence.productState}
            onOpen={onOpen}
          />
          <figcaption className="flex flex-col justify-between gap-3 border-white/10 border-t px-5 py-4 text-sm text-white/55 sm:flex-row">
            <span>{evidence.productState.caption}</span>
            <span className="font-mono text-[0.62rem] uppercase tracking-[0.14em]">
              {t("canvasGuide.viewOriginal")}
            </span>
          </figcaption>
        </figure>

        {section.id === "generate" ? (
          <div className="mt-5 grid gap-5 md:grid-cols-3">
            {evidence.outputs.map((output) => (
              <figure
                className="overflow-hidden rounded-3xl border border-white/10 bg-[#0b0b0d]"
                key={output.src}
              >
                <GuideImageButton
                  className="aspect-square w-full object-cover transition duration-700 group-hover:scale-[1.025]"
                  image={output}
                  onOpen={onOpen}
                />
                <figcaption className="border-white/10 border-t px-5 py-4 text-sm text-white/58">
                  {output.caption}
                </figcaption>
              </figure>
            ))}
          </div>
        ) : null}
        <p className="mt-6 max-w-4xl text-xs leading-6 text-white/40">
          {t("canvasGuide.operationRecord")}
          {evidence.operationSummary} · {evidence.modelLabel}
        </p>
      </div>
    </section>
  );
}

function LocalizedGuide({ guide, language }: { guide: CanvasGuide; language: "en" | "zh-CN" }) {
  const { t } = useTranslation("public", { lng: language });
  const [lightboxImage, setLightboxImage] = useState<GuideImage | null>(null);
  return (
    <>
      <main
        id="main-content"
        tabIndex={-1}
        className="canvas-guide-page dark text-foreground"
        data-testid="canvas-guide"
        style={{
          background:
            "radial-gradient(circle at 86% 7%, rgba(125,148,108,.12), transparent 28rem), linear-gradient(180deg,#0b0c0a 0%,#070807 45%,#050506 100%)",
        }}
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static schema data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Article",
              author: { "@type": "Organization", name: "Berryon" },
              description: guide.meta.description,
              headline: guide.meta.title,
              image: new URL(marketingAssetUrl(guide.meta.socialImage), SITE_URL).href,
              inLanguage: language,
            }),
          }}
          type="application/ld+json"
        />
        <header className="relative mx-auto w-full max-w-368 overflow-hidden px-4 pt-16 md:px-8 md:pt-24">
          <div className="grid gap-10 border-border border-b pb-12 lg:grid-cols-[minmax(0,0.86fr)_minmax(34rem,1.14fr)] lg:items-end lg:gap-14 lg:pb-20">
            <div className="relative z-10 lg:pb-8">
              <p className="font-mono text-[0.68rem] text-[#b8c58d] uppercase tracking-[0.22em]">
                {guide.hero.eyebrow}
              </p>
              <h1 className="mt-6 max-w-4xl font-serif text-[clamp(3.1rem,4.8vw,5.8rem)] leading-[0.92] tracking-[-0.04em] text-[#f2efe6]">
                {guide.hero.title}
              </h1>
              <p className="mt-8 max-w-xl text-pretty text-base leading-8 text-muted-foreground md:text-lg">
                {guide.hero.lead}
              </p>
            </div>
            <figure className="group relative min-h-136 overflow-hidden rounded-4xl border border-white/10 bg-[#0d1315] md:min-h-184">
              <CdnImage
                alt={guide.hero.primaryImage.alt}
                className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.015]"
                fetchPriority="high"
                height={guide.hero.primaryImage.height}
                src={guide.hero.primaryImage.src}
                width={guide.hero.primaryImage.width}
              />
              <figcaption className="absolute inset-x-0 bottom-0 bg-black/60 p-6 text-sm text-white/72 md:p-8">
                {guide.hero.primaryImage.caption}
              </figcaption>
            </figure>
          </div>
        </header>
        <nav
          aria-label={t("canvasGuide.sections")}
          className="mx-auto flex w-full max-w-368 gap-2 overflow-x-auto px-4 py-5 md:px-8"
        >
          {guide.sections.map((section) => (
            <a
              className="shrink-0 rounded-full border border-white/10 px-4 py-2 font-mono text-[0.65rem] text-white/48 uppercase tracking-[0.14em]"
              href={`#${section.id}`}
              key={section.id}
            >
              {section.number} {section.eyebrow}
            </a>
          ))}
        </nav>
        <article>
          {guide.sections.map((section, index) => (
            <GuideSection
              evidence={section.evidence}
              index={index}
              key={section.id}
              language={language}
              onOpen={setLightboxImage}
              section={section}
            />
          ))}
        </article>
        <section className="mx-auto w-full max-w-368 px-4 py-24 md:px-8 md:py-36">
          <div className="overflow-hidden rounded-4xl border border-[#b8c58d]/25 bg-[#11150f] px-6 py-12 md:px-12 md:py-16 lg:flex lg:items-end lg:justify-between">
            <div>
              <p className="font-mono text-[0.68rem] text-[#b8c58d] uppercase tracking-[0.22em]">
                {guide.cta.eyebrow}
              </p>
              <h2 className="mt-5 max-w-4xl text-balance font-serif text-[clamp(3rem,6vw,6.5rem)] leading-[0.9] text-[#f2efe6]">
                {guide.cta.title}
              </h2>
            </div>
            <a
              className="mt-10 inline-flex h-14 shrink-0 items-center gap-3 rounded-full bg-[#eef2df] px-7 font-semibold text-[#10130c] lg:mt-0"
              href="/app"
            >
              {guide.cta.label}
              <ArrowUpRight aria-hidden="true" size={18} weight="bold" />
            </a>
          </div>
        </section>
      </main>
      <Dialog
        open={Boolean(lightboxImage)}
        onOpenChange={(open) => !open && setLightboxImage(null)}
      >
        <DialogContent
          className="max-h-[92vh] max-w-[92vw] overflow-hidden border-white/15 bg-[#050506] p-3 text-white"
          srDescription={lightboxImage?.caption}
          srTitle={lightboxImage?.alt ?? t("canvasGuide.imageTitle")}
        >
          {lightboxImage ? (
            <CdnImage
              alt={lightboxImage.alt}
              className="max-h-[calc(92vh-2rem)] w-full object-contain"
              height={lightboxImage.height}
              src={lightboxImage.src}
              width={lightboxImage.width}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function CanvasGuidePage() {
  const chinese = isChinesePath(useLocation().pathname);
  const language = chinese ? "zh-CN" : "en";
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader language={language} />
      <LocalizedGuide guide={chinese ? canvasGuide : canvasGuideEn} language={language} />
      <PublicFooter language={language} />
    </div>
  );
}
