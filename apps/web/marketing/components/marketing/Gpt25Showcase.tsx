import { CdnImage } from "@/components/common/cdn-image";
import { ImageComparisonSlider } from "@/components/public/image-comparison-slider";
import { Button } from "@/components/ui/button";
import { gpt25Asset, gpt25Examples, gpt25ShowcaseExamples } from "../../data/gpt-image-25";
import { gpt25Copy } from "../../data/locales/gpt-image-25";
import { gpt25ShowcaseCopy } from "../../data/locales/gpt-image-25-showcase";
import type { MarketingLocale } from "../../lib/i18n";

const sections = ["sketch", "editing", "styles", "typography"];

export function Gpt25HeroMedia({ locale }: { locale: MarketingLocale }) {
  const copy = gpt25ShowcaseCopy[locale];
  return (
    <figure className="min-w-0">
      <div className="relative pb-8 pl-10 md:pb-12 md:pl-12">
        <CdnImage
          src={gpt25Asset("ibis-photo")}
          alt={copy.alts[0]}
          width={1024}
          height={1024}
          fetchPriority="high"
          className="aspect-square w-full rounded-xl"
        />
        <CdnImage
          src={gpt25Asset("ibis-paper")}
          alt={copy.alts[1]}
          width={1024}
          height={1024}
          className="absolute bottom-0 left-0 w-2/5 rounded-xl border-4 border-background shadow-lg"
        />
      </div>
      <figcaption className="mt-5 text-right text-sm text-muted-foreground">
        {copy.heroCaption}
      </figcaption>
    </figure>
  );
}

export function Gpt25Showcase({ locale }: { locale: MarketingLocale }) {
  const copy = gpt25ShowcaseCopy[locale];
  const pageCopy = gpt25Copy[locale];
  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6">
      <nav
        className="flex flex-wrap gap-x-8 gap-y-4 border-y border-border py-5"
        aria-label={copy.intro}
      >
        {sections.map((id, index) => (
          <a key={id} href={`#${id}`} className="text-sm underline-offset-4 hover:underline">
            <span className="mr-2 text-muted-foreground">0{index + 1}</span>
            {copy.nav[index]}
          </a>
        ))}
      </nav>
      <section
        id="sketch"
        className="grid scroll-mt-24 items-center gap-10 py-20 md:grid-cols-2 md:gap-16"
      >
        <div>
          <p className="text-sm text-muted-foreground">01 / {copy.nav[0]}</p>
          <h2 className="mt-5 text-balance font-serif text-3xl leading-tight md:text-4xl">
            {copy.sketchTitle}
          </h2>
          <p className="mt-5 leading-7 text-muted-foreground">{copy.sketchBody}</p>
          <PromptDetails locale={locale} prompt={gpt25Examples[0].prompt} />
          <Button asChild variant="secondary" className="mt-6">
            <a href="#prompt=gpt25-lamp">{pageCopy.tryInput}</a>
          </Button>
        </div>
        <ImageComparisonSlider
          before={{
            src: gpt25Asset("lamp-sketch"),
            alt: `${pageCopy.names[0]} — ${pageCopy.before}`,
            width: 1024,
            height: 1024,
            loading: "lazy",
          }}
          after={{
            src: gpt25Asset("lamp-flare"),
            alt: copy.editAlts[0],
            width: 1024,
            height: 1024,
            loading: "lazy",
          }}
          beforeLabel={pageCopy.before}
          afterLabel={pageCopy.after}
          ariaLabel={pageCopy.compare}
        />
      </section>
      <section id="editing" className="scroll-mt-24 border-t border-border py-20">
        <div className="grid gap-5 md:grid-cols-2 md:gap-16">
          <div>
            <p className="text-sm text-muted-foreground">02 / {copy.nav[1]}</p>
            <h2 className="mt-5 text-balance font-serif text-3xl leading-tight md:text-4xl">
              {copy.editTitle}
            </h2>
          </div>
          <p className="self-end leading-7 text-muted-foreground">{copy.editBody}</p>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {["lamp-flare", "lamp-edit", "lamp-apple"].map((asset, index) => (
            <figure key={asset}>
              <CdnImage
                src={gpt25Asset(asset)}
                alt={copy.editAlts[index]}
                width={1024}
                height={1024}
                loading="lazy"
                className="aspect-square w-full rounded-xl"
              />
              <figcaption className="mt-4 text-sm font-medium">{copy.editSteps[index]}</figcaption>
              {index > 0 ? (
                <PromptDetails
                  locale={locale}
                  prompt={index === 1 ? gpt25Examples[1].prompt : gpt25ShowcaseExamples[5].prompt}
                />
              ) : null}
            </figure>
          ))}
        </div>
        <Button asChild variant="secondary" className="mt-8">
          <a href="#prompt=gpt25-lamp-apple">{copy.editTry}</a>
        </Button>
      </section>
      <section id="styles" className="scroll-mt-24 border-t border-border py-20">
        <p className="text-sm text-muted-foreground">03 / {copy.nav[2]}</p>
        <h2 className="mt-5 font-serif text-3xl leading-tight md:text-4xl">{copy.styleTitle}</h2>
        <p className="mt-5 max-w-3xl leading-7 text-muted-foreground">{copy.styleBody}</p>
        <div className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2">
          {gpt25ShowcaseExamples.slice(0, 4).map((example, index) => (
            <article key={example.id}>
              <CdnImage
                src={gpt25Asset(example.after)}
                alt={copy.alts[index]}
                width={1024}
                height={1024}
                loading="lazy"
                className="aspect-square w-full rounded-xl"
              />
              <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-serif text-2xl">{copy.names[index]}</h3>
                <span className="text-xs text-muted-foreground">GPT Image 2.5 Flare</span>
              </div>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{copy.notes[index]}</p>
              <PromptDetails locale={locale} prompt={example.prompt} />
              <Button asChild variant="secondary" className="mt-4">
                <a href={`#prompt=gpt25-${example.id}`}>{copy.usePrompt}</a>
              </Button>
            </article>
          ))}
        </div>
      </section>
      <section
        id="typography"
        className="grid scroll-mt-24 items-center gap-10 border-t border-border py-20 md:grid-cols-2 md:gap-16"
      >
        <CdnImage
          src={gpt25Asset("night-market")}
          alt={copy.alts[4]}
          width={1024}
          height={1024}
          loading="lazy"
          className="aspect-square w-full rounded-xl"
        />
        <div>
          <p className="text-sm text-muted-foreground">04 / {copy.nav[3]}</p>
          <h2 className="mt-5 text-balance font-serif text-3xl leading-tight md:text-4xl">
            {copy.typeTitle}
          </h2>
          <p className="mt-5 leading-7 text-muted-foreground">{copy.typeBody}</p>
          <p className="mt-6 border-l-2 border-border pl-5 text-sm leading-6 text-muted-foreground">
            {copy.typeBrief}
          </p>
          <p className="mt-5 text-xs text-muted-foreground">GPT Image 2.5 Sunburst · 1024 × 1024</p>
          <PromptDetails locale={locale} prompt={gpt25ShowcaseExamples[4].prompt} />
          <Button asChild className="mt-6">
            <a href="#prompt=gpt25-night-market">{copy.usePrompt}</a>
          </Button>
        </div>
      </section>
      <p className="border-t border-border pt-6 text-xs leading-6 text-muted-foreground">
        {copy.evidence}
      </p>
    </div>
  );
}

function PromptDetails({ locale, prompt }: { locale: MarketingLocale; prompt: string }) {
  return (
    <details className="mt-4 text-sm">
      <summary className="w-fit cursor-pointer underline decoration-border underline-offset-4">
        {gpt25ShowcaseCopy[locale].prompt}
      </summary>
      <p
        lang="en"
        className="mt-3 max-w-prose rounded-lg bg-muted p-4 leading-6 text-muted-foreground"
      >
        {prompt}
      </p>
    </details>
  );
}
