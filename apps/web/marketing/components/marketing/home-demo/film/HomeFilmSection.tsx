import { Play } from "@phosphor-icons/react";
import { useState } from "react";
import type { HomeDemoLocale } from "../../../../data/locales/home-demo";

export interface HomeFilmSectionCopy {
  eyebrow: string;
  title: string;
  body: string;
  watch: string;
  duration: string;
}

/**
 * "Introducing Berryon" film block. The page ships only a small poster; the film's CDN URL is
 * resolved when the visitor presses play, so the asset manifest stays out of the homepage
 * bundle and the prerendered HTML never points at media that lives on the CDN.
 */
export function HomeFilmSection({
  locale,
  copy,
}: {
  locale: HomeDemoLocale;
  copy: HomeFilmSectionCopy;
}) {
  const [src, setSrc] = useState<string | null>(null);

  const play = async () => {
    const { marketingAssetUrl } = await import("../../../../lib/marketing-assets");
    setSrc(marketingAssetUrl(`/home-demo/introducing-${locale}.mp4`));
  };

  return (
    <section
      aria-labelledby="home-film-title"
      className="mx-auto w-full max-w-5xl px-4 pb-20 md:px-6"
    >
      <p className="text-center text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
        {copy.eyebrow}
      </p>
      <h2
        id="home-film-title"
        className="mt-3 text-balance text-center font-serif text-3xl leading-tight md:text-4xl"
      >
        {copy.title}
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-pretty text-center text-sm leading-6 text-muted-foreground md:text-base">
        {copy.body}
      </p>
      <div className="relative mt-8 aspect-video overflow-hidden rounded-[18px] bg-[hsl(240_8%_8%)] shadow-[0_30px_90px_rgba(20,16,8,0.25)]">
        {src ? (
          // biome-ignore lint/a11y/useMediaCaption: the film has no dialogue; its captions are burned in.
          <video src={src} controls autoPlay playsInline className="size-full" />
        ) : (
          <button
            type="button"
            onClick={() => void play()}
            className="group absolute inset-0 size-full"
            aria-label={`${copy.watch} (${copy.duration})`}
          >
            <img
              src={`/home-demo/film-poster-${locale}.webp`}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full max-w-none object-cover"
            />
            <span className="absolute bottom-6 left-6 inline-flex items-center gap-2 rounded-full bg-background/90 px-5 py-2.5 text-sm font-medium text-foreground shadow-lg transition-transform group-hover:scale-105">
              <Play aria-hidden weight="fill" className="size-4" />
              {copy.watch}
              <span className="text-muted-foreground">{copy.duration}</span>
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
