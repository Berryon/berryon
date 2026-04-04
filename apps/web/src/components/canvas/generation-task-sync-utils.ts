import { readGenerationBinding } from "@/lib/generation-binding";
import type { GenerationTaskSummary } from "@repo/shared";

type ResolutionStatus = Extract<
  GenerationTaskSummary["status"],
  "succeeded" | "failed" | "cancelled"
>;

export interface PendingGenerationBinding {
  shapeId: string;
  taskId: string;
  outputIndex: number;
  mediaType: "image" | "video";
}

export interface GenerationTaskResolutionToast {
  taskId: string;
  status: ResolutionStatus;
  message: string;
}

export function collectPendingGenerationBindings(
  shapes: Array<{
    id: string;
    type: string;
    meta: unknown;
  }>,
): PendingGenerationBinding[] {
  return shapes.flatMap((shape) => {
    if (shape.type !== "image" && shape.type !== "video") {
      return [];
    }

    const binding = readGenerationBinding(shape.meta);
    if (!binding || binding.status !== "pending") {
      return [];
    }

    return [
      {
        shapeId: shape.id,
        taskId: binding.taskId,
        outputIndex: binding.outputIndex,
        mediaType: binding.mediaType,
      },
    ];
  });
}

export function getResultForBinding(
  task: GenerationTaskSummary,
  binding: PendingGenerationBinding,
): { kind: "image" | "video"; mediaId: string; resultUrl: string } | null {
  if (task.status !== "succeeded") {
    return null;
  }

  if (task.resultVideoId && task.resultUrl) {
    return {
      kind: "video",
      mediaId: task.resultVideoId,
      resultUrl: task.resultUrl,
    };
  }

  const urls = task.resultUrls ?? (task.resultUrl ? [task.resultUrl] : []);
  const ids = task.resultImageIds ?? (task.resultImageId ? [task.resultImageId] : []);
  const resultUrl = urls[binding.outputIndex];
  const mediaId = ids[binding.outputIndex];

  if (!resultUrl || !mediaId) {
    return null;
  }

  return {
    kind: "image",
    mediaId,
    resultUrl,
  };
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
