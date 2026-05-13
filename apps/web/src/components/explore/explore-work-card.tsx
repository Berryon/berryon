import { CdnMediaPreview } from "@/components/common/optimized-cdn-image";
import { getExploreWorkRoute } from "@/lib/routes";
import { Image } from "@phosphor-icons/react";
import type { ExploreWorkSummary } from "@repo/shared";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

interface ExploreWorkCardProps {
  work: ExploreWorkSummary;
  showAuthor?: boolean;
  className?: string;
  actions?: ReactNode;
}

function ExploreCover({ work }: { work: ExploreWorkSummary }) {
  const { t } = useTranslation("projects");

  if (!work.coverUrl) {
    return (
      <div className="flex h-full items-center justify-center bg-muted/30 text-muted-foreground/50">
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

export function ExploreWorkCard({
  work,
  showAuthor = true,
  className,
  actions,
}: ExploreWorkCardProps) {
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
      className={className}
    >
      <div className="relative h-full">
        <button
          type="button"
          onClick={handleOpen}
          aria-label={t("home.explore.openWork", { title: work.title })}
          className="group block h-full w-full overflow-hidden rounded-xl border border-border/80 bg-card/80 text-left transition-[border-color,background-color,transform] duration-200 hover:-translate-y-0.5 hover:border-border hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <div className="relative aspect-[4/3] overflow-hidden bg-muted/30">
            <ExploreCover work={work} />
          </div>
          <div className="p-3">
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="line-clamp-1 text-sm font-medium text-foreground">{work.title}</h3>
                {showAuthor ? (
                  <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                    {t("home.explore.byAuthor", { author: authorName })}
                  </p>
                ) : null}
              </div>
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
        {actions ? <div className="absolute right-2 top-2 z-10">{actions}</div> : null}
      </div>
    </motion.article>
  );
}

export function ExploreWorkCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-card/70">
      <div className="aspect-[4/3] animate-pulse bg-muted/40" />
      <div className="space-y-2 p-3">
        <div className="h-4 w-3/4 animate-pulse rounded bg-muted/50" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-muted/40" />
      </div>
    </div>
  );
}
