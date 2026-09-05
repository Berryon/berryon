import type { MarketingToolTaskSummary } from "../../lib/marketing-tools-api";

type MarketingToolRunnerStatusCopy = {
  status: {
    ahead: string;
    cancelled: string;
    failed: string;
    queued: string;
    ready: string;
    running: string;
    succeeded: string;
  };
};

export function readPromptSlugFromHash() {
  const hash = window.location.hash.slice(1);
  if (!hash.startsWith("prompt=")) return null;

  try {
    return decodeURIComponent(hash.slice("prompt=".length));
  } catch {
    return null;
  }
}

export function getLocalizedTaskStatusLabel(
  task: MarketingToolTaskSummary | null,
  copy: MarketingToolRunnerStatusCopy,
) {
  if (!task) return copy.status.ready;
  if (task.status === "queued") {
    return task.queuePosition
      ? `${copy.status.queued} · ${task.queuePosition + 1} ${copy.status.ahead}`
      : copy.status.queued;
  }
  if (task.status === "running") return copy.status.running;
  if (task.status === "succeeded") return copy.status.succeeded;
  if (task.status === "cancelled") return copy.status.cancelled;
  return copy.status.failed;
}
