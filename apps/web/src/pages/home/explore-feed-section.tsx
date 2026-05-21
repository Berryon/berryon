import { ExploreWorkCard, ExploreWorkCardSkeleton } from "@/components/explore/explore-work-card";
import { useExploreWorks } from "@/hooks/use-explore";
import { getShowcaseExploreListParams } from "@/lib/showcase";
import { cn } from "@/lib/utils";
import { Image } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";

interface ExploreFeedSectionProps {
  className?: string;
}

export function ExploreFeedSection({ className }: ExploreFeedSectionProps) {
  const { data, isPending, isError } = useExploreWorks(getShowcaseExploreListParams(20));
  const { t } = useTranslation("projects");
  const works = data?.works ?? [];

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

      {isPending ? (
        <div
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          aria-label={t("home.explore.loading")}
        >
          {["explore-sk-1", "explore-sk-2", "explore-sk-3", "explore-sk-4"].map((id) => (
            <ExploreWorkCardSkeleton key={id} />
          ))}
        </div>
      ) : null}

      {!isPending && isError ? (
        <div className="rounded-xl border border-border/70 bg-card/70 px-4 py-8 text-center text-sm text-muted-foreground">
          {t("home.explore.error")}
        </div>
      ) : null}

      {!isPending && !isError && works.length === 0 ? (
        <div className="rounded-xl border border-border/70 bg-card/70 px-4 py-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-border/70 bg-secondary/40 text-muted-foreground">
            <Image className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-sm font-medium text-foreground">
            {t("home.explore.emptyTitle")}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">{t("home.explore.emptyDescription")}</p>
        </div>
      ) : null}

      {!isPending && !isError && works.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {works.map((work) => (
            <ExploreWorkCard key={work.id} work={work} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
