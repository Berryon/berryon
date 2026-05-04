import { CdnMediaPreview } from "@/components/common/optimized-cdn-image";
import { useExploreWorks } from "@/hooks/use-explore";
import { getExploreWorkRoute } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { Image, Sparkle } from "@phosphor-icons/react";
import type { ExploreWorkSummary } from "@repo/shared";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

interface ExploreFeedSectionProps {
  className?: string;
}

function ExploreCover({ work }: { work: ExploreWorkSummary }) {
  const { t } = useTranslation("projects");

  if (!work.coverUrl) {
    return (
      <div className="flex h-full items-center justify-center bg-muted/30 text-muted-foreground/45">
        <Image className="h-8 w-8" aria-hidden="true" />
        <span className="sr-only">{t("home.explore.noCover")}</span>
      </div>
    );
  }

  return (
    <CdnMediaPreview
      src={work.coverUrl}
      mediaType={null}
      imagePreset="projectCard"
      videoPreset="assetCard"
      alt={work.title}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.025] group-focus-visible:scale-[1.025]"
      loading="lazy"
      decoding="async"
    />
  );
}

function ExploreCard({ work }: { work: ExploreWorkSummary }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation("projects");
  const authorName = work.author.name?.trim() || t("home.explore.unknownAuthor");

  const handleOpen = () => {
    navigate(getExploreWorkRoute(work.slug), {
      state: { backgroundLocation: location },
    });
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
    >
      <button
        type="button"
        onClick={handleOpen}
        aria-label={t("home.explore.openWork", { title: work.title })}
        className="group block h-full w-full overflow-hidden rounded-xl border border-border/80 bg-card/80 text-left transition-[border-color,background-color,transform] duration-200 hover:-translate-y-0.5 hover:border-border hover:bg-accent/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-muted/30">
          <ExploreCover work={work} />
        </div>
        <div className="p-3">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="line-clamp-1 text-sm font-medium text-foreground">{work.title}</h3>
              <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                {t("home.explore.byAuthor", { author: authorName })}
              </p>
            </div>
            {work.remixAllowed ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/70 bg-secondary/50 px-2 py-1 text-[11px] font-medium text-muted-foreground">
                <Sparkle className="h-3 w-3" aria-hidden="true" />
                {t("home.explore.remixable")}
              </span>
            ) : null}
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t("home.explore.mediaCount", { count: work.mediaCount })}</span>
            {work.category ? (
              <>
                <span aria-hidden="true">/</span>
                <span className="line-clamp-1">{work.category}</span>
              </>
            ) : null}
          </div>
        </div>
      </button>
    </motion.article>
  );
}

export function ExploreFeedSection({ className }: ExploreFeedSectionProps) {
  const { data, isPending, isError } = useExploreWorks({ size: 20, cursor: null });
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
            <div key={id} className="overflow-hidden rounded-xl border border-border/70 bg-card/70">
              <div className="aspect-[4/3] animate-pulse bg-muted/35" />
              <div className="space-y-2 p-3">
                <div className="h-4 w-3/4 animate-pulse rounded bg-muted/45" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-muted/35" />
              </div>
            </div>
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
            <ExploreCard key={work.id} work={work} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
