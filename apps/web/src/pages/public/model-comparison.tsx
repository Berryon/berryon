import { type MetaFunction, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import {
  createPublicLocaleLinks,
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import {
  comparisonStillSpec,
  GPT_VS_NANO_OG_SRC,
  type GptVsNanoBrief,
  gptVsNanoBriefs,
} from "../../../marketing/data/gpt-vs-nano-proofs";
import { getGptImage2VsNanoBanana2Copy } from "../../../marketing/data/locales/gpt-image-2-vs-nano-banana-2";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";

const PATH = "/gpt-image-2-vs-nano-banana-2";
const ogImage = marketingAssetUrl(GPT_VS_NANO_OG_SRC);

export const handle = { indexable: true };
export const meta: MetaFunction = ({ location }) => {
  const locale = getPublicLocale(location.pathname);
  const copy = getGptImage2VsNanoBanana2Copy(locale);
  const canonical = getLocalizedCanonical(PATH, location.pathname);
  return [
    { title: copy.seoTitle },
    { name: "description", content: copy.seoDescription },
    { property: "og:title", content: copy.seoTitle },
    { property: "og:description", content: copy.seoDescription },
    { property: "og:type", content: "article" },
    { property: "og:url", content: canonical },
    { property: "og:image", content: ogImage },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:type", content: "image/webp" },
    { property: "og:image:alt", content: copy.socialAlt },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: ogImage },
    { name: "twitter:image:alt", content: copy.socialAlt },
    ...createPublicLocaleLinks(PATH, location.pathname, ["en", "zh-CN"]),
  ];
};

function imageClass(aspectRatio: GptVsNanoBrief["aspectRatio"]) {
  if (aspectRatio === "9:16") return "aspect-9/16 w-full rounded-xl bg-card object-contain";
  return "aspect-16/9 w-full rounded-xl bg-card object-contain";
}

function pairGridClass(aspectRatio: GptVsNanoBrief["aspectRatio"]) {
  if (aspectRatio === "9:16") return "mt-5 grid gap-6 md:mx-auto md:max-w-3xl md:grid-cols-2";
  return "mt-5 grid gap-6 md:grid-cols-2";
}

export default function ModelComparisonPage() {
  const locale = getPublicLocale(useLocation().pathname);
  const copy = getGptImage2VsNanoBanana2Copy(locale);
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static schema data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: copy.faqs.map((faq) => ({
                "@type": "Question",
                acceptedAnswer: { "@type": "Answer", text: faq.answer },
                name: faq.question,
              })),
            }),
          }}
          type="application/ld+json"
        />

        <section className="mx-auto w-full max-w-352 px-4 pt-10 pb-10 md:px-6 md:pt-16">
          <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
            {copy.eyebrow}
          </p>
          <h1 className="mt-4 max-w-5xl font-serif text-4xl leading-tight tracking-[-0.04em] md:text-5xl">
            {copy.h1}
          </h1>
          <p className="mt-6 max-w-3xl text-base text-muted-foreground leading-7 sm:text-lg sm:leading-8">
            {copy.lede}
          </p>
          <div className="mt-10" data-testid="comparison-proofs">
            {gptVsNanoBriefs.map((brief) => {
              const text = copy.pairs[brief.id];
              const cards = [
                {
                  kind: "gpt" as const,
                  still: brief.gpt,
                  label: copy.modelGpt,
                  alt: text.gptAlt,
                  observation: text.gptObservation,
                },
                {
                  kind: "nano" as const,
                  still: brief.nano,
                  label: copy.modelNano,
                  alt: text.nanoAlt,
                  observation: text.nanoObservation,
                },
              ];
              return (
                <article className="mt-12 first:mt-0" data-pair={brief.id} key={brief.id}>
                  <h2 className="font-serif text-3xl md:text-4xl">{text.title}</h2>
                  <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-7">
                    {text.brief}
                  </p>
                  <div className={pairGridClass(brief.aspectRatio)}>
                    {cards.map((card) => {
                      const spec = comparisonStillSpec({
                        label: card.label,
                        kind: card.kind,
                        width: card.still.width,
                        height: card.still.height,
                        aspectRatio: brief.aspectRatio,
                        taskId: card.still.taskId,
                      });
                      return (
                        <figure className="min-w-0" key={card.still.src}>
                          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                            <h3 className="font-medium">{card.label}</h3>
                            <a
                              className="text-sm underline underline-offset-4"
                              href={marketingAssetUrl(card.still.src)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {copy.proofOpen} ↗
                            </a>
                          </div>
                          <CdnImage
                            alt={card.alt}
                            src={card.still.src}
                            width={card.still.width}
                            height={card.still.height}
                            className={imageClass(brief.aspectRatio)}
                            loading={brief.id === "watch" ? "eager" : "lazy"}
                          />
                          <figcaption className="mt-3 text-muted-foreground text-sm leading-7">
                            <p className="text-xs leading-6">{spec}</p>
                            <p className="mt-2">{card.observation}</p>
                          </figcaption>
                        </figure>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
          <p className="mt-8 max-w-4xl text-muted-foreground text-xs leading-6">{copy.proofNote}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild className="h-auto max-w-full whitespace-normal py-3 text-center">
              <a href="/app">{copy.primaryCta}</a>
            </Button>
            <Button asChild variant="secondary">
              <a href={getLocalizedPublicPath("/gpt-image-2", locale)}>{copy.secondaryGptCta}</a>
            </Button>
            <Button asChild variant="secondary">
              <a href={getLocalizedPublicPath("/nano-banana-2", locale)}>{copy.secondaryNanoCta}</a>
            </Button>
          </div>
        </section>

        <section
          className="border-border border-y py-16 md:py-24"
          data-testid="model-comparison-table"
        >
          <div className="mx-auto w-full max-w-352 px-4 md:px-6">
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {copy.tableEyebrow}
            </p>
            <h2 className="mt-4 max-w-4xl font-serif text-4xl leading-none md:text-5xl">
              {copy.tableTitle}
            </h2>
            <p className="mt-4 max-w-2xl text-muted-foreground text-sm leading-7">
              {copy.tableCaption}
            </p>
            <div className="mt-10 overflow-x-auto border-border border-t">
              <table className="w-full min-w-176 text-left text-sm">
                <caption className="sr-only">{copy.tableCaption}</caption>
                <thead>
                  <tr className="border-border border-b text-[0.68rem] text-muted-foreground tracking-[0.14em]">
                    {copy.tableHead.map((heading) => (
                      <th className="py-4 pr-6 font-bold" key={heading}>
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {copy.tableRows.map((row) => (
                    <tr className="border-border border-b align-top" key={row[0]}>
                      {row.map((cell, index) => (
                        <td
                          className={
                            index === 0
                              ? "py-5 pr-6 font-medium leading-7"
                              : "py-5 pr-6 text-muted-foreground leading-7"
                          }
                          key={cell}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-5 max-w-3xl text-muted-foreground text-xs leading-6">
              {copy.tableNote}
            </p>
          </div>
        </section>

        <section className="mx-auto w-full max-w-352 px-4 py-16 md:px-6 md:py-24">
          <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
            {copy.sourcesEyebrow}
          </p>
          <h2 className="mt-4 max-w-4xl font-serif text-4xl leading-none md:text-5xl">
            {copy.sourcesTitle}
          </h2>
          <p className="mt-5 max-w-3xl text-muted-foreground text-sm leading-7">
            {copy.sourcesBody}
          </p>
          <div className="mt-8 grid border-border border-t md:grid-cols-3">
            {copy.sources.map((source) => (
              <a
                className="border-border border-b py-6 hover:bg-card/25 md:px-6 md:not-last:border-r"
                href={source.href}
                key={source.href}
                rel="noreferrer"
                target="_blank"
              >
                <span className="font-serif text-2xl">{source.label} ↗</span>
                <span className="mt-3 block text-muted-foreground text-sm leading-7">
                  {source.description}
                </span>
              </a>
            ))}
          </div>
        </section>

        <section className="border-border border-y py-16 md:py-24">
          <div className="mx-auto w-full max-w-352 px-4 md:px-6">
            <div className="grid gap-10 lg:grid-cols-[0.68fr_1.32fr]">
              <div>
                <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                  {copy.limitsEyebrow}
                </p>
                <h2 className="mt-4 font-serif text-4xl leading-none md:text-5xl">
                  {copy.limitsTitle}
                </h2>
              </div>
              <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2">
                {[
                  [copy.gptLimitsTitle, copy.gptLimits],
                  [copy.nanoLimitsTitle, copy.nanoLimits],
                ].map(([title, limits]) => (
                  <article className="bg-card p-6 sm:p-7" key={title as string}>
                    <h3 className="font-serif text-2xl">{title as string}</h3>
                    <ul className="mt-4 grid gap-3 text-muted-foreground text-sm leading-7">
                      {(limits as readonly string[]).map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-352 px-4 py-16 md:px-6 md:py-24">
          <h2 className="font-serif text-4xl leading-none md:text-5xl">{copy.relatedTitle}</h2>
          <div className="mt-8 grid border-border border-t sm:grid-cols-2 lg:grid-cols-3">
            {copy.relatedLinks.map((link) => (
              <a
                className="border-border border-b py-6 sm:px-6 sm:odd:border-r"
                href={getLocalizedPublicPath(link.href, locale)}
                key={link.href}
              >
                <span className="font-serif text-2xl">{link.label} →</span>
              </a>
            ))}
          </div>
        </section>

        <section className="border-border border-y py-16 md:py-24" data-testid="comparison-faq">
          <div className="mx-auto w-full max-w-352 px-4 md:px-6">
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {copy.faqEyebrow}
            </p>
            <h2 className="mt-4 font-serif text-4xl leading-none md:text-5xl">{copy.faqTitle}</h2>
            <p className="mt-5 max-w-2xl text-muted-foreground text-sm leading-7">{copy.faqBody}</p>
            <div className="mt-10 grid border-border border-t md:grid-cols-2">
              {copy.faqs.map((faq) => (
                <article
                  className="border-border border-b py-6 md:px-6 md:odd:border-r"
                  key={faq.question}
                >
                  <h3 className="font-serif text-2xl">{faq.question}</h3>
                  <p className="mt-3 text-muted-foreground text-sm leading-7">{faq.answer}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="px-4 py-16 text-center md:px-6 md:py-24">
          <div className="mx-auto max-w-175">
            <p className="text-[13px] text-muted-foreground">{copy.closeEyebrow}</p>
            <h2 className="mt-3 font-serif text-3xl leading-tight md:text-4xl">
              {copy.closeTitle}
            </h2>
            <p className="mt-5 text-muted-foreground leading-7">{copy.closeBody}</p>
            <Button asChild className="mt-8 h-auto max-w-full whitespace-normal py-3 text-center">
              <a href="/app">{copy.primaryCta}</a>
            </Button>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
