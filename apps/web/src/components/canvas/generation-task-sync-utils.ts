import { readGenerationBinding } from "@/lib/generation-binding";
import type { GenerationTaskSummary } from "@repo/shared";
import { getGenerationTaskErrorMessage } from "./generation-task-panel-utils";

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

const isVideoTask = (task: GenerationTaskSummary): boolean =>
  task.type === "video_generate" || task.type === "video_edit";

function getTaskOperation(task: GenerationTaskSummary): string | null {
  const payload = task.requestPayload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }

  const operation = (payload as { operation?: unknown }).operation;
  return typeof operation === "string" ? operation : null;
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
  if (task.status !== "succeeded" || !task.results) {
    return null;
  }

  const result = task.results[binding.outputIndex];
  if (!result) {
    return null;
  }

  return {
    kind: result.mediaType,
    mediaId: result.mediaId,
    resultUrl: result.url,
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
    contentPolicy: string;
  },
): GenerationTaskResolutionToast[] {
  const toasts: GenerationTaskResolutionToast[] = [];

  for (const task of tasks) {
    const previousStatus = previousStatuses.get(task.id);
    if (!previousStatus || previousStatus === task.status) {
      continue;
    }

    // Decompose tasks dispatch their own (more specific) toasts via the
    // generation-task store finalize handlers. Skip the generic copy here
    // so we don't double-toast.
    const operation = getTaskOperation(task);
    if (operation === "decompose") {
      continue;
    }

    if (task.status === "succeeded") {
      toasts.push({
        taskId: task.id,
        status: "succeeded",
        message: isVideoTask(task) ? copy.videoReady : copy.imageReady,
      });
      continue;
    }

    if (task.status === "failed") {
      const errorMessage = getGenerationTaskErrorMessage(task, copy);
      toasts.push({
        taskId: task.id,
        status: "failed",
        message: errorMessage || (isVideoTask(task) ? copy.videoFailed : copy.imageFailed),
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
