import type { GenerationTaskSummary } from "@repo/shared";

export function getGenerationTaskActionKind(status: GenerationTaskSummary["status"]) {
  if (status === "queued") {
    return "cancel";
  }

  if (status === "failed") {
    return "retry";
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
