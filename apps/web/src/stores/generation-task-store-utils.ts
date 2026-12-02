import type { GenerationTaskStatusUpdate, GenerationTaskSummary } from "@repo/shared";
import { ApiError } from "@/lib/api";

export interface CanvasGenerationTask extends GenerationTaskSummary {
  shapeIds: string[];
}

export type GenerationTaskStoreUpdate = GenerationTaskSummary | GenerationTaskStatusUpdate;

export function shouldPollGenerationTask(task: GenerationTaskSummary, now = Date.now()): boolean {
  if (task.status === "queued" || task.status === "running") return true;
  return (
    task.status === "failed" &&
    task.errorCode === "generation_delivery_timeout" &&
    task.creditsReservationStatus === "refunded" &&
    !task.cancellationRequestedAt &&
    now < Date.parse(task.createdAt) + 24 * 60 * 60 * 1000
  );
}

function hasSameTaskValues(existing: CanvasGenerationTask, next: CanvasGenerationTask): boolean {
  return (Object.keys(next) as Array<keyof CanvasGenerationTask>).every((key) => {
    if (Object.is(existing[key], next[key])) return true;
    return (
      (key === "results" || key === "creditReceipt") &&
      JSON.stringify(existing[key]) === JSON.stringify(next[key])
    );
  });
}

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
  if (existing) {
    const olderVersion =
      task.stateVersion !== undefined &&
      existing.stateVersion !== undefined &&
      task.stateVersion < existing.stateVersion;
    const newerVersion =
      task.stateVersion !== undefined &&
      existing.stateVersion !== undefined &&
      task.stateVersion > existing.stateVersion;
    const olderTimestamp =
      !newerVersion && Date.parse(task.updatedAt) < Date.parse(existing.updatedAt);
    if (olderVersion || olderTimestamp) return existing;
  }

  if (!("requestPayload" in task)) {
    if (!existing) {
      return null;
    }

    const merged: CanvasGenerationTask = {
      ...existing,
      ...task,
      queuePosition: task.queuePosition ?? existing.queuePosition,
      etaSeconds: task.etaSeconds ?? existing.etaSeconds,
      shapeIds: existing.shapeIds,
    };
    return hasSameTaskValues(existing, merged) ? existing : merged;
  }

  return {
    ...task,
    shapeIds: existing?.shapeIds ?? [],
  };
}
