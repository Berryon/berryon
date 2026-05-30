import { ExploreMasonryGrid } from "@/components/explore/explore-masonry-grid";
import { useInfiniteExploreWorks } from "@/hooks/use-explore";
import { getShowcaseExploreListParams } from "@/lib/showcase";
import { cn } from "@/lib/utils";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

interface ExploreFeedSectionProps {
  className?: string;
}

export function ExploreFeedSection({ className }: ExploreFeedSectionProps) {
  const listParams = useMemo(() => getShowcaseExploreListParams(20), []);
  const { data, isPending, isError, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteExploreWorks(listParams);
  const { t } = useTranslation("projects");
  const works = useMemo(() => data?.pages.flatMap((page) => page.works) ?? [], [data]);
  const handleLoadMore = useCallback(() => {
    void fetchNextPage();
  }, [fetchNextPage]);

  return (
    <section className={cn("mt-14", className)}>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {t("home.explore.eyebrow")}
          </p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight text-foreground">
            {t("home.explore.title")}
          </h2>
        </div>
        <p className="max-w-md text-sm text-muted-foreground">{t("home.explore.description")}</p>
      </div>

      <ExploreMasonryGrid
        works={works}
        loading={isPending}
        error={isError}
        loadingLabel={t("home.explore.loading")}
        errorLabel={t("home.explore.error")}
        emptyTitle={t("home.explore.emptyTitle")}
        emptyDescription={t("home.explore.emptyDescription")}
        canLoadMore={Boolean(hasNextPage)}
        loadingMore={isFetchingNextPage}
        onLoadMore={handleLoadMore}
      />
    </section>
  );
}
