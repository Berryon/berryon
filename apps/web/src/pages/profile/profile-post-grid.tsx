import { ExploreWorkCard } from "@/components/explore/explore-work-card";
import { Image } from "@phosphor-icons/react";
import type { ExploreWorkSummary } from "@repo/shared";
import { useTranslation } from "react-i18next";

interface ProfilePostGridProps {
  works: ExploreWorkSummary[];
  isOwner: boolean;
}

function EmptyState({ isOwner }: { isOwner: boolean }) {
  const { t } = useTranslation("projects");

  return (
    <div className="rounded-2xl border border-border/70 bg-card/70 px-4 py-12 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-border/70 bg-secondary/40 text-muted-foreground">
        <Image className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-sm font-medium text-foreground">
        {isOwner ? t("profile.grid.ownerEmptyTitle") : t("profile.grid.publicEmptyTitle")}
      </h2>
      <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
        {isOwner
          ? t("profile.grid.ownerEmptyDescription")
          : t("profile.grid.publicEmptyDescription")}
      </p>
    </div>
  );
}

export function ProfilePostGrid({ works, isOwner }: ProfilePostGridProps) {
  const { t } = useTranslation("projects");

  if (works.length === 0) {
    return <EmptyState isOwner={isOwner} />;
  }

  return (
    <section aria-label={t("profile.grid.label")}>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {t("profile.grid.eyebrow")}
          </p>
          <h2 className="mt-2 text-lg font-semibold tracking-tight text-foreground">
            {t("profile.grid.title")}
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">
          {t("profile.grid.count", { count: works.length })}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {works.map((work) => (
          <ExploreWorkCard key={work.id} work={work} showAuthor={false} />
        ))}
      </div>
    </section>
  );
}
