import type { GenerationTaskSummary } from "@repo/shared";

const ACTIVE_STATUSES = new Set<GenerationTaskSummary["status"]>(["queued", "running"]);

interface TaskPanelSections<
  TTask extends { status: GenerationTaskSummary["status"]; updatedAt: string },
> {
  active: TTask[];
  recent: TTask[];
}

export function splitGenerationTasksForPanel<
  TTask extends { status: GenerationTaskSummary["status"]; updatedAt: string },
>(tasks: TTask[], options?: { recentLimit?: number }): TaskPanelSections<TTask> {
  const recentLimit = options?.recentLimit ?? 6;
  const sortedTasks = [...tasks].sort(
    (left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
  );

  return {
    active: sortedTasks.filter((task) => ACTIVE_STATUSES.has(task.status)),
    recent: sortedTasks.filter((task) => !ACTIVE_STATUSES.has(task.status)).slice(0, recentLimit),
  };
}

export function getGenerationTaskActionKind(status: GenerationTaskSummary["status"]) {
  if (status === "queued") {
    return "cancel";
  }

  if (status === "failed") {
    return "retry";
  }

  return null;
}
