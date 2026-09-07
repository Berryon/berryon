import { styleCollectionCopy } from "../../../marketing/data/style-collection";
import { type MarketingLocale, getLocalizedPath } from "../../../marketing/lib/i18n";

export function StyleCollectionLink({ locale }: { locale: MarketingLocale }) {
  return (
    <div className="mx-auto max-w-352 px-4 pt-5 md:px-6">
      <a
        href={getLocalizedPath("/styles", locale)}
        className="inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span aria-hidden>←</span>
        {styleCollectionCopy[locale].back}
      </a>
    </div>
  );
}
