import { ArrowUpRight } from "@phosphor-icons/react";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { logoGeneratorCopy } from "../../../marketing/data/locales/logo-generator";
import { logoExamples } from "../../../marketing/data/logo-styles";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

export function LogoGeneratorHero({ locale, title }: { locale: MarketingLocale; title: string }) {
  const copy = logoGeneratorCopy[locale];
  const heroExamples = [logoExamples[2], logoExamples[1], logoExamples[6], logoExamples[7]];
  return (
    <section
      className="mx-auto grid max-w-352 items-center gap-10 px-4 py-12 md:px-6 md:py-16 lg:grid-cols-[0.9fr_1.1fr]"
      data-testid="logo-generator-hero"
    >
      <div>
        <h1 className="text-sm font-medium tracking-wide">{title}</h1>
        <p className="mt-5 max-w-xl font-serif text-5xl leading-[1.08] tracking-tight md:text-6xl">
          {copy.headline}
        </p>
        <p className="mt-6 max-w-lg text-base leading-7 text-muted-foreground">{copy.body}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button asChild className="h-12 rounded-full px-6">
            <a href="#marketing-tool-runner">
              {copy.create}
              <ArrowUpRight aria-hidden />
            </a>
          </Button>
          <Button asChild variant="outline" className="h-12 rounded-full px-6">
            <a href="#ai-logo-generator-examples">{copy.explore}</a>
          </Button>
        </div>
        <p className="mt-5 max-w-md text-xs leading-6 text-muted-foreground">{copy.note}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 overflow-hidden rounded-2xl">
        {heroExamples.map((example, index) => (
          <CdnImage
            key={example.id}
            src={`/logo-generator/${example.id}.webp`}
            alt={`${example.brand} · ${example.title[locale]}`}
            width={1024}
            height={1024}
            loading="eager"
            fetchPriority={index === 0 ? "high" : "auto"}
            className="aspect-square w-full rounded-xl object-contain"
          />
        ))}
      </div>
    </section>
  );
}

export function LogoGeneratorExamples({ locale }: { locale: MarketingLocale }) {
  const copy = logoGeneratorCopy[locale];
  return (
    <section
      id="ai-logo-generator-examples"
      className="mx-auto max-w-352 scroll-mt-32 px-4 py-14 md:px-6 md:py-20"
      data-testid="logo-generator-examples"
    >
      <h2 className="font-serif text-4xl tracking-tight md:text-5xl">{copy.gallery}</h2>
      <p className="mt-4 max-w-2xl text-muted-foreground leading-7">{copy.galleryBody}</p>
      <div className="mt-8 grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
        {logoExamples.map((example) => (
          <a
            key={example.id}
            href={`#prompt=${example.slug}`}
            className="group min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            aria-label={`${copy.choose}: ${example.title[locale]}`}
          >
            <CdnImage
              src={`/logo-generator/${example.id}.webp`}
              alt={`${example.brand} · ${example.title[locale]}`}
              width={1024}
              height={1024}
              loading="lazy"
              className="aspect-square w-full rounded-xl object-contain"
            />
            <div className="mt-3 flex items-center justify-between gap-2">
              <h3 className="font-medium text-sm">{example.title[locale]}</h3>
              <ArrowUpRight aria-hidden className="size-4 shrink-0" />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {copy.generated} ·{" "}
              {example.model === "gpt-image-2" ? "GPT Image 2" : "GPT Image 2.5 Flare"}
            </p>
          </a>
        ))}
      </div>
    </section>
  );
}
