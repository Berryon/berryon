import { ApiError } from "@/lib/api";
import type { GenerationTaskStatusUpdate, GenerationTaskSummary } from "@repo/shared";

export interface CanvasGenerationTask extends GenerationTaskSummary {
  shapeIds: string[];
}

export type GenerationTaskStoreUpdate = GenerationTaskSummary | GenerationTaskStatusUpdate;

export function toGenerationTaskErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}

export function justSucceeded(
  prev: GenerationTaskSummary | undefined,
  next: GenerationTaskSummary,
): boolean {
  return next.status === "succeeded" && prev?.status !== "succeeded";
}

export function justFailed(
  prev: GenerationTaskSummary | undefined,
  next: GenerationTaskSummary,
): boolean {
  return next.status === "failed" && prev?.status !== "failed";
}

export function getTaskOperation(task: GenerationTaskSummary): string | null {
  const payload = task.requestPayload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }

  const operation = (payload as { operation?: unknown }).operation;
  return typeof operation === "string" ? operation : null;
}

export function shouldIncludeTaskPayload(
  tasks: ReadonlyMap<string, CanvasGenerationTask>,
  taskIds: string[],
  explicitlyRequested?: boolean,
): boolean {
  if (explicitlyRequested !== undefined) {
    return explicitlyRequested;
  }

  return taskIds.some((taskId) => {
    const task = tasks.get(taskId);
    const payload = task?.requestPayload;
    return Boolean(
      payload &&
        typeof payload === "object" &&
        !Array.isArray(payload) &&
        Object.keys(payload).length === 0,
    );
  });
}

export function mergeTask(
  existing: CanvasGenerationTask | undefined,
  task: GenerationTaskStoreUpdate,
): CanvasGenerationTask | null {
  if (!("requestPayload" in task)) {
    if (!existing) {
      return null;
    }

    return {
      ...existing,
      ...task,
      queuePosition: task.queuePosition ?? existing.queuePosition,
      etaSeconds: task.etaSeconds ?? existing.etaSeconds,
      shapeIds: existing.shapeIds,
    };
  }

  return {
    ...task,
    shapeIds: existing?.shapeIds ?? [],
  };
}
