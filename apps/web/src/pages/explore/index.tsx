import { ExploreMasonryGrid } from "@/components/explore/explore-masonry-grid";
import { useExploreCategories, useInfiniteExploreWorks } from "@/hooks/use-explore";
import { cn } from "@/lib/utils";
import type { ExploreCategory } from "@repo/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

function getCategoryLabel(category: ExploreCategory, language: string | undefined) {
  return language?.toLowerCase().startsWith("zh") ? category.labelZh : category.labelEn;
}

export function ExplorePage() {
  const { i18n, t } = useTranslation("projects");
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | null>(null);
  const { data: categoriesData } = useExploreCategories();
  const categories = categoriesData?.categories ?? [];
  const listParams = useMemo(
    () => ({
      size: 30,
      ...(selectedCategorySlug ? { publicCategorySlug: selectedCategorySlug } : {}),
    }),
    [selectedCategorySlug],
  );
  const { data, isPending, isError, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteExploreWorks(listParams);
  const works = useMemo(() => data?.pages.flatMap((page) => page.works) ?? [], [data]);
  const categoryLabels = useMemo(
    () =>
      new Map(
        categories.map((category) => [
          category.slug,
          getCategoryLabel(category, i18n.resolvedLanguage),
        ]),
      ),
    [categories, i18n.resolvedLanguage],
  );

  return (
    <div className="mx-auto w-full max-w-[1480px] px-3 py-6 sm:px-5 lg:px-7">
      <section>
        <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              {t("explore.page.eyebrow")}
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {t("explore.page.title")}
            </h1>
          </div>
          <p className="max-w-xl text-sm text-muted-foreground">{t("explore.page.description")}</p>
        </div>

        <div
          aria-label={t("explore.page.categoryTabs")}
          className="-mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategorySlug === null}
            onClick={() => setSelectedCategorySlug(null)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors",
              selectedCategorySlug === null
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-card/60 text-muted-foreground hover:border-border/90 hover:text-foreground",
            )}
          >
            {t("explore.page.allCategories")}
          </button>
          {categories.map((category) => {
            const selected = selectedCategorySlug === category.slug;
            return (
              <button
                key={category.slug}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setSelectedCategorySlug(category.slug)}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors",
                  selected
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card/60 text-muted-foreground hover:border-border/90 hover:text-foreground",
                )}
              >
                {getCategoryLabel(category, i18n.resolvedLanguage)}
              </button>
            );
          })}
        </div>

        <ExploreMasonryGrid
          works={works}
          loading={isPending}
          error={isError}
          loadingLabel={t("explore.page.loading")}
          errorLabel={t("explore.page.error")}
          emptyTitle={t("explore.page.emptyTitle")}
          emptyDescription={t("explore.page.emptyDescription")}
          categoryLabels={categoryLabels}
          canLoadMore={Boolean(hasNextPage)}
          loadingMore={isFetchingNextPage}
          onLoadMore={() => {
            void fetchNextPage();
          }}
        />
      </section>
    </div>
  );
}
