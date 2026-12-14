import { FilmSlateIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { FlowShowcaseSummary } from "@repo/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { FlowShowcaseCardSkeleton } from "./flow-showcase-card";

const GRID_CLASS = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";
const SKELETON_COUNT = 6;

function StatePanel({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-card/70 px-4 py-12 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-border/70 bg-secondary/40 text-muted-foreground">
        {icon}
      </div>
      <h2 className="mt-4 text-sm font-medium text-foreground">{title}</h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

interface FlowShowcaseGridProps {
  items: FlowShowcaseSummary[] | undefined;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  renderCard: (showcase: FlowShowcaseSummary, index: number) => ReactNode;
}

/** Loading skeletons, an error with retry, an empty state, or the responsive card grid. */
export function FlowShowcaseGrid({
  items,
  loading,
  error,
  onRetry,
  renderCard,
}: FlowShowcaseGridProps) {
  const { t } = useTranslation("nodeFlow");

  if (items && items.length > 0) return <div className={GRID_CLASS}>{items.map(renderCard)}</div>;
  if (loading) {
    return (
      <div className={GRID_CLASS} aria-busy="true" aria-label={t("showcase.loading")} role="status">
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: Static skeleton cells have no identity.
          <FlowShowcaseCardSkeleton key={index} />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <StatePanel
        icon={<WarningCircleIcon aria-hidden="true" className="size-6" />}
        title={t("showcase.error.title")}
        description={t("showcase.error.description")}
        action={
          <Button type="button" variant="outline" onClick={onRetry}>
            {t("showcase.error.retry")}
          </Button>
        }
      />
    );
  }
  return (
    <StatePanel
      icon={<FilmSlateIcon aria-hidden="true" className="size-6" />}
      title={t("showcase.empty.title")}
      description={t("showcase.empty.description")}
    />
  );
}
