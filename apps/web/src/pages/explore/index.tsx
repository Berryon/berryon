import { ExploreMasonryGrid } from "@/components/explore/explore-masonry-grid";
import { useInfiniteExploreWorks } from "@/hooks/use-explore";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

export function ExplorePage() {
  const { t } = useTranslation("projects");
  const { data, isPending, isError, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteExploreWorks({ size: 30 });
  const works = useMemo(() => data?.pages.flatMap((page) => page.works) ?? [], [data]);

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

        <ExploreMasonryGrid
          works={works}
          loading={isPending}
          error={isError}
          loadingLabel={t("explore.page.loading")}
          errorLabel={t("explore.page.error")}
          emptyTitle={t("explore.page.emptyTitle")}
          emptyDescription={t("explore.page.emptyDescription")}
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
