import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import {
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import {
  getKling30Proofs,
  kling40Guide,
  kling40Route,
  kling40Sources,
  kling40Stills,
} from "../../../marketing/data/kling-4-0";
import { getKling40Copy } from "../../../marketing/data/locales/kling-4-0";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createBreadcrumbJsonLd } from "../../../marketing/lib/page-meta";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const pageCopy = getKling40Copy(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    canonicalPath: kling40Route,
    description: pageCopy.description,
    imagePath: kling40Stills.fight.src,
    title: pageCopy.title,
  })(args);
};

export default function Kling40Page() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const pageCopy = getKling40Copy(locale);
  const canonical = getLocalizedCanonical(kling40Route, pathname);
  const plansHref = getLocalizedPublicPath("/pricing?tab=subscription", locale);
  const proofs = getKling30Proofs();
  const schema = [
    createBreadcrumbJsonLd([{ name: "Kling 4.0", path: kling40Route }], locale),
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: pageCopy.h1,
      description: pageCopy.description,
      url: canonical,
      citation: kling40Sources.map((source, index) => ({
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
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-6xl px-5 pt-8 pb-16 md:px-8"
        data-testid="kling-4-0"
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll("<", "\\u003c") }}
          type="application/ld+json"
        />
        <section className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
          <OfficialStill
            alt={pageCopy.fightAlt}
            caption={pageCopy.fightCaption}
            href={kling40Guide}
            linkLabel={pageCopy.guideLink}
            note={pageCopy.stillNote}
            src={kling40Stills.fight.src}
            height={kling40Stills.fight.height}
            width={kling40Stills.fight.width}
          />
          <div className="lg:col-start-1 lg:row-start-1">
            <p className="font-bold text-muted-foreground text-xs tracking-[0.16em]">
              {pageCopy.eyebrow}
            </p>
            <h1 className="mt-3 font-serif text-4xl leading-[1.05] tracking-tight md:text-5xl">
              {pageCopy.h1}
            </h1>
            <p className="mt-3 text-muted-foreground text-sm">{pageCopy.facts}</p>
            <p className="mt-5 max-w-xl text-muted-foreground leading-7">{pageCopy.lede}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                className="inline-flex h-11 items-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
                href="/app"
              >
                {pageCopy.canvasCta}
              </a>
              <a
                className="inline-flex h-11 items-center rounded-full border border-border px-5 text-sm"
                href={plansHref}
              >
                {pageCopy.plansCta}
              </a>
            </div>
          </div>
        </section>

        <section className="mt-16 border-border border-t pt-10">
          <h2 className="font-serif text-3xl">{pageCopy.modelsTitle}</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
            {pageCopy.modelsIntro}
          </p>
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            {pageCopy.models.map((model) => (
              <article className="rounded-2xl border border-border p-5" key={model.name}>
                <h3 className="font-serif text-2xl">{model.name}</h3>
                <p className="mt-2 text-sm">{model.role}</p>
                <ul className="mt-4 space-y-2 text-muted-foreground text-sm leading-6">
                  {model.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16 grid items-center gap-8 border-border border-t pt-10 lg:grid-cols-2">
          <OfficialStill
            alt={pageCopy.dragonAlt}
            caption={pageCopy.dragonCaption}
            href={kling40Guide}
            linkLabel={pageCopy.guideLink}
            note={pageCopy.stillNote}
            src={kling40Stills.dragon.src}
            height={kling40Stills.dragon.height}
            width={kling40Stills.dragon.width}
          />
          <div className="lg:col-start-1 lg:row-start-1">
            <h2 className="font-serif text-3xl">{pageCopy.sharedTitle}</h2>
            <ul className="mt-5 space-y-3 text-muted-foreground text-sm leading-6">
              {pageCopy.shared.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mt-16 border-border border-t pt-10">
          <h2 className="font-serif text-3xl">{pageCopy.availabilityTitle}</h2>
          <p className="mt-5 max-w-3xl text-muted-foreground text-sm leading-7">
            {pageCopy.availabilityBody}
          </p>
        </section>

        <section className="mt-16 border-border border-t pt-10">
          <h2 className="font-serif text-3xl">{pageCopy.todayTitle}</h2>
          <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-6">
            {pageCopy.todayBody}
          </p>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {proofs.map((proof) => (
              <figure className="min-w-0" key={proof.id}>
                <video
                  aria-label={proof.title[locale]}
                  className="aspect-video w-full rounded-xl bg-muted object-contain"
                  controls
                  muted
                  playsInline
                  poster={marketingAssetUrl(proof.poster ?? "")}
                  preload="none"
                  src={marketingAssetUrl(proof.src)}
                />
                <figcaption className="mt-3 text-muted-foreground text-sm leading-6">
                  <p className="font-medium text-foreground">{proof.title[locale]}</p>
                  <p className="mt-1">
                    {proof.duration}s · {proof.resolution} · {pageCopy.proofNote}
                  </p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="mt-16 border-border border-t pt-10" id="faq">
          <h2 className="font-serif text-3xl">{pageCopy.faqTitle}</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {pageCopy.faqs.map(([question, answer]) => (
              <article key={question}>
                <h3 className="font-semibold">{question}</h3>
                <p className="mt-2 text-muted-foreground text-sm leading-6">{answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16 border-border border-t pt-8" data-testid="related-models">
          <h2 className="font-serif text-2xl">{pageCopy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {pageCopy.related.map(([label, href]) => (
              <a href={getLocalizedPublicPath(href, locale)} key={href}>
                {label}
              </a>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="font-serif text-2xl">{pageCopy.sourcesTitle}</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {kling40Sources.map((source, index) => (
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

function OfficialStill({
  alt,
  caption,
  height,
  href,
  linkLabel,
  note,
  src,
  width,
}: {
  alt: string;
  caption: string;
  height: number;
  href: string;
  linkLabel: string;
  note: string;
  src: string;
  width: number;
}) {
  return (
    <figure className="min-w-0 lg:col-start-2">
      <img // cdn-image-ok: official Kling guide still, not an R2 URL
        alt={alt}
        className="aspect-video w-full rounded-xl object-cover"
        height={height}
        src={src}
        width={width}
      />
      <figcaption className="mt-3 text-muted-foreground text-sm leading-6">
        <p>{caption}</p>
        <p className="mt-1">{note}</p>
        <a
          className="mt-2 inline-flex underline underline-offset-4"
          href={href}
          rel="noreferrer"
          target="_blank"
        >
          {linkLabel}
        </a>
      </figcaption>
    </figure>
  );
}
