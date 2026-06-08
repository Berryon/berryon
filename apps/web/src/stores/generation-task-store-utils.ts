import { ApiError } from "@/lib/api";
import type { GenerationTaskSummary } from "@repo/shared";

export interface CanvasGenerationTask extends GenerationTaskSummary {
  shapeIds: string[];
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

export function mergeTask(
  existing: CanvasGenerationTask | undefined,
  task: GenerationTaskSummary,
): CanvasGenerationTask {
  return {
    ...task,
    shapeIds: existing?.shapeIds ?? [],
  };
}
