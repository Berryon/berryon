/**
 * Pure download feedback mapping for multi-selection downloads (matrix HI09).
 *
 * Downloads are read-only. These helpers only normalize the core's result counts into the single
 * outcome used for the progress label and the one result toast.
 */
export type NodeFlowDownloadOutcomeKind = "success" | "partial" | "failed";

export interface NodeFlowDownloadOutcome {
  kind: NodeFlowDownloadOutcomeKind;
  downloaded: number;
  failed: number;
}

export interface NodeFlowDownloadProgressValue {
  completed: number;
  total: number;
}

function nonNegativeCount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.trunc(value);
}

/** Maps the core result to exactly one user-facing outcome; invalid counts behave like zero. */
export function getNodeFlowDownloadOutcome(
  downloaded: number,
  failed: number,
): NodeFlowDownloadOutcome {
  const safeDownloaded = nonNegativeCount(downloaded);
  const safeFailed = nonNegativeCount(failed);
  let kind: NodeFlowDownloadOutcomeKind = "success";
  if (safeFailed > 0) kind = safeDownloaded > 0 ? "partial" : "failed";
  return { kind, downloaded: safeDownloaded, failed: safeFailed };
}

/** Clamps core progress for display; an unusable total reports 0/0 and completed is an integer. */
export function clampNodeFlowDownloadProgress(
  completed: number,
  total: number,
): NodeFlowDownloadProgressValue {
  if (!Number.isFinite(total) || total <= 0) return { completed: 0, total: 0 };
  const clamped = Number.isFinite(completed) ? Math.min(Math.max(completed, 0), total) : 0;
  return { completed: Math.trunc(clamped), total };
}
