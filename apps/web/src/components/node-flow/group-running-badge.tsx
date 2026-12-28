import { useTranslation } from "react-i18next";
import { Shimmer } from "@/components/ui/shimmer";

export interface NodeFlowGroupRunningBadgeProps {
  /** Progress of this group's own run; undefined when the group is not running. */
  progress?: { done: number; total: number };
}

/** "Running 3/12" chip on a group frame so a run whose dialog was closed stays visible. */
export function NodeFlowGroupRunningBadge({ progress }: NodeFlowGroupRunningBadgeProps) {
  const { t } = useTranslation("nodeFlow");
  if (!progress) return null;
  return (
    <span className="shrink-0 text-[11px] tabular-nums" role="status">
      <Shimmer>
        {t("groupExecution.runningProgress", { done: progress.done, total: progress.total })}
      </Shimmer>
    </span>
  );
}
