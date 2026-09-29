import { ArrowUpRight } from "@phosphor-icons/react";
import { CdnImage } from "@/components/common/cdn-image";
import {
  designCollectionCopy,
  designStyleCollection,
} from "../../../marketing/data/design-style-collection";
import { getLocalizedPath, type MarketingLocale } from "../../../marketing/lib/i18n";
import { trackMarketingToolEvent } from "../../../marketing/lib/marketing-analytics";

export function DesignStyleGallery({
  locale,
  source,
  currentRoute,
}: {
  locale: MarketingLocale;
  source: string;
  currentRoute?: string;
}) {
  const copy = designCollectionCopy[locale];
  const styles = designStyleCollection.filter((style) => style.route !== currentRoute);
  return (
    <section
      className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:px-10"
      aria-labelledby="design-styles-title"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-border border-t pt-8">
        <div>
          <h2 id="design-styles-title" className="font-serif text-3xl tracking-tight md:text-4xl">
            {currentRoute ? copy.relatedTitle : copy.title}
          </h2>
          <p className="mt-3 max-w-2xl text-muted-foreground leading-7">{copy.body}</p>
        </div>
        <a
          href={getLocalizedPath("/styles", locale)}
          className="text-sm font-medium underline underline-offset-4"
        >
          {copy.all}
        </a>
      </div>
      <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-3 md:gap-x-6">
        {styles.map((style) => (
          <a
            key={style.id}
            href={getLocalizedPath(style.route, locale)}
            className="group rounded-xl focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-4"
            onClick={() =>
              trackMarketingToolEvent("marketing_tool_discover", {
                toolSlug: style.route.slice(1),
                locale,
                source,
              })
            }
          >
            <div className="aspect-4/5 overflow-hidden rounded-xl bg-muted">
              <CdnImage
                src={style.afterSrc}
                alt={style.copy[locale][0]}
                width={960}
                height={1200}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-contain motion-safe:transition-transform motion-safe:group-hover:scale-[1.02]"
              />
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{copy[style.kind]}</p>
            <h3 className="mt-1 font-medium text-base md:text-lg">{style.copy[locale][0]}</h3>
            <span className="mt-2 inline-flex items-center gap-1 text-xs md:text-sm">
              {copy.action}
              <ArrowUpRight size={14} aria-hidden />
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}
