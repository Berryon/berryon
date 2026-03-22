import type { GenerationTaskSummary } from "@repo/shared";

type ResolutionStatus = Extract<
  GenerationTaskSummary["status"],
  "succeeded" | "failed" | "cancelled"
>;

export interface GenerationTaskResolutionToast {
  taskId: string;
  status: ResolutionStatus;
  message: string;
}

export function getGenerationTaskResolutionToasts(
  tasks: GenerationTaskSummary[],
  previousStatuses: Map<string, GenerationTaskSummary["status"]>,
  copy: {
    imageReady: string;
    videoReady: string;
    cancelled: string;
    imageFailed: string;
    videoFailed: string;
  },
): GenerationTaskResolutionToast[] {
  const toasts: GenerationTaskResolutionToast[] = [];

  for (const task of tasks) {
    const previousStatus = previousStatuses.get(task.id);
    if (!previousStatus || previousStatus === task.status) {
      continue;
    }

    if (task.status === "succeeded") {
      toasts.push({
        taskId: task.id,
        status: "succeeded",
        message: task.type === "video_generate" ? copy.videoReady : copy.imageReady,
      });
      continue;
    }

    if (task.status === "failed") {
      toasts.push({
        taskId: task.id,
        status: "failed",
        message:
          task.errorMessage ||
          (task.type === "video_generate" ? copy.videoFailed : copy.imageFailed),
      });
      continue;
    }

    if (task.status === "cancelled") {
      toasts.push({
        taskId: task.id,
        status: "cancelled",
        message: copy.cancelled,
      });
    }
  }

  return toasts;
}
