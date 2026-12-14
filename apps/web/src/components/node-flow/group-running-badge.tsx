import { useTranslation } from "react-i18next";

export interface NodeFlowGroupRunningBadgeProps {
  /** Progress of this group's own run; undefined when the group is not running. */
  progress?: { done: number; total: number };
}

/** "Running 3/12" chip on a group frame so a run whose dialog was closed stays visible. */
export function NodeFlowGroupRunningBadge({ progress }: NodeFlowGroupRunningBadgeProps) {
  const { t } = useTranslation("nodeFlow");
  if (!progress) return null;
  return (
    <span className="nf-group-running" role="status">
      {t("groupExecution.runningProgress", { done: progress.done, total: progress.total })}
    </span>
  );
}
