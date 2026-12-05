import { ArrowUpRight } from "@phosphor-icons/react";
import type { MetaFunction } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { createPublicLocaleLinks } from "@/lib/public-locale";
import { skincarePackagingCase as page } from "../../../marketing/data/locales/skincare-packaging-design";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { SITE_BASE_URL as SITE_URL } from "../../../marketing/lib/routes";

const canonical = `${SITE_URL}${page.path}`;
const socialImage = new URL(marketingAssetUrl(page.hero.src), SITE_URL).href;

export const handle = { indexable: true };
export const meta: MetaFunction = ({ location }) => [
  { title: page.title },
  { name: "description", content: page.description },
  { property: "og:title", content: page.title },
  { property: "og:description", content: page.description },
  { property: "og:type", content: "article" },
  { property: "og:site_name", content: "Berryon" },
  { property: "og:url", content: canonical },
  { property: "og:image", content: socialImage },
  { name: "twitter:card", content: "summary_large_image" },
  { name: "twitter:title", content: page.title },
  { name: "twitter:description", content: page.description },
  { name: "twitter:image", content: socialImage },
  ...createPublicLocaleLinks(page.path, location.pathname, ["en"]),
];

type CaseImage = {
  src: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
};

function CaseFigure({
  image,
  className = "",
  imageClassName = "w-full",
  priority = false,
}: {
  image: CaseImage;
  className?: string;
  imageClassName?: string;
  priority?: boolean;
}) {
  return (
    <figure className={`overflow-hidden rounded-2xl border border-border bg-card ${className}`}>
      <a
        aria-label={`${page.openFullImage}: ${image.alt}`}
        className="block focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
        href={marketingAssetUrl(image.src)}
        rel="noopener noreferrer"
        target="_blank"
      >
        <CdnImage
          alt={image.alt}
          className={imageClassName}
          decoding="async"
          fetchPriority={priority ? "high" : undefined}
          height={image.height}
          loading={priority ? "eager" : "lazy"}
          src={image.src}
          width={image.width}
        />
      </a>
      <figcaption className="flex items-start justify-between gap-4 border-border border-t px-4 py-3 text-muted-foreground text-xs leading-5 sm:px-5">
        <span>{image.caption}</span>
        <span className="shrink-0 text-foreground/65">{page.openFullImage} ↗</span>
      </figcaption>
    </figure>
  );
}

function SectionHeading({ number, title, body }: { number: string; title: string; body: string }) {
  return (
    <div className="grid gap-5 border-border border-t pt-8 lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-10 lg:pt-12">
      <p className="font-mono text-muted-foreground text-xs uppercase tracking-[0.16em]">
        {number}
      </p>
      <div className="max-w-3xl">
        <h2 className="font-serif text-4xl leading-tight tracking-tight text-foreground md:text-5xl">
          {title}
        </h2>
        <p className="mt-5 text-base leading-8 text-muted-foreground">{body}</p>
      </div>
    </div>
  );
}

export default function SkincarePackagingDesignPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicHeader locale="en" />
      <main id="main-content" tabIndex={-1} data-testid="skincare-packaging-case">
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static schema data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Article",
              mainEntityOfPage: canonical,
              headline: page.title,
              description: page.description,
              image: socialImage,
              author: { "@type": "Organization", name: "Berryon" },
              publisher: { "@type": "Organization", name: "Berryon" },
              dateModified: "2026-10-06",
              inLanguage: "en",
            }),
          }}
          type="application/ld+json"
        />

        <header className="mx-auto grid w-full max-w-352 gap-8 px-4 pt-10 pb-14 md:px-6 md:pt-16 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-x-14 lg:gap-y-0 lg:pb-20">
          <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
            <p className="font-mono text-muted-foreground text-xs uppercase tracking-[0.16em]">
              {page.eyebrow} · {page.updated}
            </p>
            <h1 className="mt-6 max-w-xl font-serif text-[clamp(2.5rem,5.3vw,5.75rem)] leading-[0.98] tracking-tight">
              {page.heading}
            </h1>
          </div>
          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
            <CaseFigure
              image={page.hero}
              imageClassName="aspect-square w-full object-cover"
              priority
            />
            <p className="mt-3 font-mono text-muted-foreground text-xs uppercase tracking-[0.12em]">
              {page.heroNote}
            </p>
          </div>
          <div className="lg:col-start-1 lg:row-start-2 lg:self-start">
            <p className="max-w-xl text-base leading-8 text-muted-foreground md:text-lg lg:mt-7">
              {page.intro}
            </p>
            <a
              className="mt-9 inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground transition hover:opacity-85"
              href={page.trialUrl}
            >
              {page.ctaLabel} <ArrowUpRight aria-hidden="true" size={18} />
            </a>
            <p className="mt-3 text-muted-foreground text-xs">{page.ctaBody}</p>
          </div>
        </header>

        <nav
          aria-label={page.contents}
          className="mx-auto flex w-full max-w-352 flex-wrap gap-x-6 gap-y-3 border-border border-y px-4 py-5 text-sm md:px-6"
        >
          <span className="font-semibold">{page.contents}</span>
          {page.sections.map(([id, label]) => (
            <a
              className="text-muted-foreground underline-offset-4 hover:underline"
              href={`#${id}`}
              key={id}
            >
              {label}
            </a>
          ))}
        </nav>

        <article className="mx-auto w-full max-w-352 space-y-20 px-4 py-20 md:px-6 md:py-28 lg:space-y-28">
          <section className="scroll-mt-32" id="starting-point">
            <SectionHeading
              number="01 / Source"
              title={page.sourceHeading}
              body={page.sourceBody}
            />
            <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(16rem,0.55fr)] lg:items-center lg:gap-14">
              <CaseFigure image={page.source} imageClassName="aspect-square w-full object-cover" />
              <div className="border-border border-l pl-6">
                <p className="font-mono text-muted-foreground text-xs uppercase tracking-[0.16em]">
                  {page.briefLabel}
                </p>
                <blockquote className="mt-5 font-serif text-2xl leading-snug md:text-3xl">
                  “{page.brief}”
                </blockquote>
              </div>
            </div>
          </section>

          <section className="scroll-mt-32" id="directions">
            <SectionHeading
              number="02 / Explore"
              title={page.directionsHeading}
              body={page.directionsBody}
            />
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {page.directions.map((direction) => (
                <div key={direction.number}>
                  <CaseFigure
                    image={direction.image}
                    imageClassName="aspect-square w-full object-cover"
                  />
                  <p className="mt-5 font-mono text-muted-foreground text-xs uppercase tracking-[0.15em]">
                    {direction.number} / {direction.name}
                  </p>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">
                    {direction.summary}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="scroll-mt-32" id="revision">
            <SectionHeading
              number="03 / Refine"
              title={page.revisionHeading}
              body={page.revisionBody}
            />
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              <CaseFigure
                image={page.directions[1].image}
                imageClassName="aspect-square w-full object-cover"
              />
              <CaseFigure image={page.refined} imageClassName="aspect-square w-full object-cover" />
            </div>
            <p className="mt-5 max-w-3xl border-border border-l-2 pl-5 text-sm leading-7 text-muted-foreground">
              {page.revisionTip}
            </p>
          </section>

          <section className="scroll-mt-32" id="campaign">
            <SectionHeading
              number="04 / Adapt"
              title={page.campaignHeading}
              body={page.campaignBody}
            />
            <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,0.46fr)_minmax(0,0.54fr)] lg:items-end">
              <CaseFigure image={page.hero} imageClassName="aspect-square w-full object-cover" />
              <div>
                <p className="mb-5 max-w-xl text-sm leading-7 text-muted-foreground">
                  {page.processNote}
                </p>
                <CaseFigure image={page.banner} imageClassName="aspect-video w-full object-cover" />
              </div>
            </div>
          </section>

          <section
            className="scroll-mt-32 border-border border-t pt-8 lg:pt-12"
            id="practical-notes"
          >
            <h2 className="max-w-3xl font-serif text-4xl leading-tight tracking-tight md:text-5xl">
              {page.limitsHeading}
            </h2>
            <p className="mt-5 max-w-3xl text-base leading-8 text-muted-foreground">
              {page.limitsBody} {page.fdaLinkIntro}{" "}
              <a
                className="text-foreground underline underline-offset-4"
                href="https://www.fda.gov/cosmetics/cosmetics-labeling-regulations/cosmetics-labeling-guide"
                rel="noopener noreferrer"
                target="_blank"
              >
                {page.fdaLinkLabel}
              </a>
              .
            </p>
          </section>

          <section className="scroll-mt-32 border-border border-t pt-8 lg:pt-12" id="questions">
            <h2 className="font-serif text-4xl leading-tight tracking-tight md:text-5xl">
              {page.faqHeading}
            </h2>
            <div className="mt-8 max-w-4xl divide-y divide-border border-border border-y">
              {page.faqs.map((faq) => (
                <details className="group py-5" key={faq.question}>
                  <summary className="cursor-pointer pr-6 font-semibold">{faq.question}</summary>
                  <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </section>
        </article>

        <aside className="bg-muted/55">
          <div className="mx-auto grid w-full max-w-352 gap-8 px-4 py-16 md:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div>
              <p className="font-mono text-muted-foreground text-xs uppercase tracking-[0.16em]">
                {page.relatedHeading}
              </p>
              <h2 className="mt-4 max-w-2xl font-serif text-4xl leading-tight md:text-5xl">
                {page.ctaHeading}
              </h2>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground">
                {page.ctaBody}
              </p>
              <div className="mt-5 flex flex-wrap gap-5 text-sm">
                <a className="underline underline-offset-4" href="/guides/canvas">
                  {page.canvasGuideLabel}
                </a>
                <a className="underline underline-offset-4" href="/tools">
                  {page.toolsLabel}
                </a>
              </div>
            </div>
            <a
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground transition hover:opacity-85"
              href={page.trialUrl}
            >
              {page.ctaLabel} <ArrowUpRight aria-hidden="true" size={18} />
            </a>
          </div>
        </aside>
      </main>
      <PublicFooter locale="en" />
    </div>
  );
}
