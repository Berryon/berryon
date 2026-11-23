import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { componentCopy } from "../../../marketing/data/locales/components";
import { retroPosterCopy } from "../../../marketing/data/locales/retro-geometric-poster";
import { retroPosterSlug, retroPosterStyle } from "../../../marketing/data/retro-geometric-poster";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

export function RetroPosterHero({ locale }: { locale: MarketingLocale }) {
  const copy = retroPosterCopy[locale];
  return (
    <section
      className="mx-auto grid max-w-352 gap-y-5 px-4 pb-10 pt-2 md:grid-cols-[1fr_0.9fr] md:gap-x-12 md:gap-y-0 md:px-6 md:pb-16 md:pt-4"
      data-testid="retro-poster-hero"
    >
      <h1 className="max-w-xl text-balance font-serif text-4xl leading-[0.98] tracking-tight md:col-start-1 md:row-start-1 md:self-end md:text-5xl lg:text-7xl">
        {copy.title}
      </h1>
      <figure className="mx-auto w-full max-w-[17rem] md:col-start-2 md:row-span-2 md:row-start-1 md:max-w-md">
        <CdnImage
          src={retroPosterStyle.afterSrc}
          alt={copy.balloon[2]}
          width={768}
          height={1024}
          fetchPriority="high"
          className="aspect-3/4 w-full object-contain"
        />
        <figcaption className="mt-2 flex flex-wrap justify-between gap-2 border-border border-t pt-2 text-xs text-muted-foreground">
          <span>{copy.balloon[0]}</span>
          <span>{copy.after}</span>
        </figcaption>
      </figure>
      <div className="max-w-xl md:col-start-1 md:row-start-2 md:self-start md:pt-5">
        <p className="max-w-lg text-pretty text-base leading-7 text-muted-foreground md:text-lg md:leading-8">
          {copy.intro}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 md:mt-7">
          <Button asChild className="h-11 rounded-full px-6">
            <a href="#marketing-tool-runner">{copy.make}</a>
          </Button>
          <a
            className="inline-flex min-h-11 items-center text-sm font-medium underline decoration-border underline-offset-4 hover:decoration-current"
            href={`#${retroPosterSlug}-examples`}
          >
            {componentCopy[locale].toolHero.seeExamples}
          </a>
        </div>
      </div>
    </section>
  );
}
