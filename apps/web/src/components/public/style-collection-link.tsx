import { styleCollectionCopy } from "../../../marketing/data/style-collection";
import { getToolCategory } from "../../../marketing/data/tool-categories";
import { getLocalizedPath, type MarketingLocale } from "../../../marketing/lib/i18n";

export function StyleCollectionLink({
  locale,
  route = "/styles",
}: {
  locale: MarketingLocale;
  route?: string;
}) {
  const design = getToolCategory(route) === "design";
  return (
    <div className="mx-auto max-w-352 px-4 pt-5 md:px-6">
      <a
        href={getLocalizedPath(design ? "/tools?category=design" : "/styles", locale)}
        className="inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span aria-hidden>←</span>
        {styleCollectionCopy[locale][design ? "backDesign" : "back"]}
      </a>
    </div>
  );
}
