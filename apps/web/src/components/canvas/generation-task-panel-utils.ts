import type { GenerationTaskSummary } from "@repo/shared";

export function getGenerationTaskActionKind(status: GenerationTaskSummary["status"]) {
  if (status === "queued") {
    return "cancel";
  }

  return null;
}

export function getGenerationTaskStatusLabel(status: GenerationTaskSummary["status"]) {
  switch (status) {
    case "queued":
      return "Queued";
    case "running":
      return "Running";
    case "succeeded":
      return "Done";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
  }
}

export function getRecentTaskSummary(
  task: Pick<GenerationTaskSummary, "status" | "type" | "errorMessage">,
  copy: {
    imageReady: string;
    videoReady: string;
    cancelled: string;
  },
) {
  if (task.status === "failed" && task.errorMessage) {
    return task.errorMessage;
  }

  if (task.status === "cancelled") {
    return copy.cancelled;
  }

  if (task.status === "succeeded") {
    return task.type === "video_generate" ? copy.videoReady : copy.imageReady;
  }

  return null;
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export function canApplyTaskToCanvas(
  task: GenerationTaskSummary,
  existingTaskIds: Set<string>,
  nowMs: number,
): boolean {
  if (task.status !== "succeeded") {
    return false;
  }
  if (!task.results || task.results.length === 0) {
    return false;
  }
  if (existingTaskIds.has(task.id)) {
    return false;
  }

  const completedRaw = task.finishedAt ?? task.updatedAt;
  if (!completedRaw) {
    return false;
  }
  const completedMs = new Date(completedRaw).getTime();
  if (!Number.isFinite(completedMs)) {
    return false;
  }
  if (nowMs - completedMs >= TWENTY_FOUR_HOURS_MS) {
    return false;
  }
  return true;
}
