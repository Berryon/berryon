import type { GenerationTaskSummary } from "@repo/shared";
import { useEffect, useState } from "react";

export const RUNNING_CANCEL_AFTER_MS = 3 * 60 * 1000;
export const TICK_MS = 10_000;

/**
 * A running generation task becomes cancellable once it has been running for
 * 3 minutes. Early-running tasks stay non-cancellable so users don't
 * accidentally kill a healthy generation; after the window the provider is
 * likely stuck and the platform refunds the reservation.
 */
export function isRunningCancelEligible(
  task: GenerationTaskSummary | undefined,
  now = Date.now(),
): boolean {
  if (!task || task.status !== "running" || !task.startedAt) return false;
  const startedAt = Date.parse(task.startedAt);
  if (Number.isNaN(startedAt)) return false;
  return now - startedAt >= RUNNING_CANCEL_AFTER_MS;
}

export function isTaskCancellable(
  task: GenerationTaskSummary | undefined,
  now = Date.now(),
): boolean {
  if (!task) return false;
  return task.status === "queued" || isRunningCancelEligible(task, now);
}

export function useTaskCancellable(task: GenerationTaskSummary | undefined): boolean {
  const [cancellable, setCancellable] = useState(() => isRunningCancelEligible(task));

  useEffect(() => {
    if (!task || task.status !== "running") {
      setCancellable(false);
      return;
    }
    const evaluate = () => setCancellable(isRunningCancelEligible(task));
    evaluate();
    const interval = setInterval(evaluate, TICK_MS);
    return () => clearInterval(interval);
  }, [task]);

  return cancellable;
}
