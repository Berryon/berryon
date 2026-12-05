import {
  dreamcoreVideoCopy,
  dreamcoreVideoExamples,
} from "../../../marketing/data/dreamcore-examples";
import type { MarketingLocale } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { getLocalizedPublicPath } from "../../lib/public-locale";

export function DreamcoreVideoExamples({ locale }: { locale: MarketingLocale }) {
  const copy = dreamcoreVideoCopy[locale];
  return (
    <section
      className="mx-auto w-full max-w-352 px-4 py-12 md:px-6"
      data-testid="dreamcore-video-examples"
      id="dreamcore-videos"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <h2 className="font-serif text-4xl tracking-[-0.04em] md:text-5xl">{copy.title}</h2>
        <div className="max-w-xl">
          <p className="text-muted-foreground text-sm leading-6">{copy.body}</p>
          <a
            className="mt-2 inline-flex text-sm font-medium underline underline-offset-4"
            href={getLocalizedPublicPath("/ai-video-generator", locale)}
          >
            {copy.link}
          </a>
        </div>
      </div>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {dreamcoreVideoExamples.map((video) => (
          <figure className="min-w-0" key={video.id}>
            <video
              aria-label={video.title[locale]}
              className="aspect-video h-auto w-full rounded-2xl border border-border bg-black object-cover"
              controls
              height={video.height}
              {...{ loading: "lazy" }}
              muted
              playsInline
              poster={marketingAssetUrl(video.poster)}
              preload="none"
              src={marketingAssetUrl(video.src)}
              width={video.width}
            />
            <figcaption className="mt-3 text-sm leading-6">
              <p className="font-medium">{video.title[locale]}</p>
              <p className="mt-1 text-muted-foreground">{copy.spec}</p>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
