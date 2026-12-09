import { useCallback, useEffect, useRef, useState } from "react";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { submitGenerationCommand } from "@/lib/generation-command-headers";
import { getMarketingToolTask } from "@/lib/marketing-tool-client";
import { pollTask } from "@/lib/poll-task";
import { marketingTaskErrorMessage } from "../../lib/marketing-task-error";
import {
  ACTIVE_TASK_STATUSES,
  type MarketingToolTaskSummary,
  readStorage,
  removeStorage,
  writeStorage,
} from "../../lib/marketing-tools-api";

export function isMarketingTaskActive(
  taskId: string | null,
  task: MarketingToolTaskSummary | null,
): boolean {
  return Boolean(taskId && (!task || ACTIVE_TASK_STATUSES.has(task.status)));
}

type UseMarketingGenerationTaskOptions = {
  failedMessage: string;
  missingErrorMessage: string;
  pollIntervalMs?: number;
  pollingErrorMessage: string;
  storageKeyPrefix: string;
  userId?: string;
};

/**
 * Shared async task lifecycle for public marketing generators.
 * Enforces in-flight submission locking (`submitting` + synchronous ref) and active-task
 * locking (`queued` / `running`) so a second balance-charging task cannot be submitted until
 * the active task finishes, fails, is cancelled, or disappears.
 */
export function useMarketingGenerationTask({
  failedMessage,
  missingErrorMessage,
  pollIntervalMs = 4000,
  pollingErrorMessage,
  storageKeyPrefix,
  userId,
}: UseMarketingGenerationTaskOptions) {
  const storageKey = `${storageKeyPrefix}:${userId ?? "guest"}:task`;
  const [task, setTask] = useState<MarketingToolTaskSummary | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const ownerRef = useRef(userId);
  ownerRef.current = userId;

  const active = isMarketingTaskActive(taskId, task);
  const locked = submitting || active;

  useEffect(() => {
    setTask(null);
    setError(null);
    setTaskId(userId ? readStorage(storageKey) : null);
  }, [storageKey, userId]);

  useEffect(() => {
    if (!taskId || !userId) return;
    return pollTask(
      async () => {
        const next = await getMarketingToolTask(taskId);
        if (!next) throw new Error(missingErrorMessage);
        return next;
      },
      (next) => {
        if (ownerRef.current !== userId) return;
        setTask(next);
        if (next.status === "failed" || next.status === "cancelled") {
          removeStorage(storageKey);
          setError(marketingTaskErrorMessage(next, { failed: failedMessage }));
          return;
        }
        setError(null);
      },
      (pollError) => {
        if (ownerRef.current !== userId) return;
        const missing = pollError instanceof Error && pollError.message === missingErrorMessage;
        setError(missing ? missingErrorMessage : pollingErrorMessage);
        if (missing) {
          setTask(null);
          setTaskId(null);
          removeStorage(storageKey);
        }
      },
      pollIntervalMs,
    );
  }, [
    failedMessage,
    missingErrorMessage,
    pollIntervalMs,
    pollingErrorMessage,
    storageKey,
    taskId,
    userId,
  ]);

  const submitTask = useCallback(
    async (
      send: (headers: Record<string, string>) => Promise<{ task: MarketingToolTaskSummary }>,
      onError: (submissionError: unknown) => string,
      options?: {
        idempotencyKey?: string;
        onAccepted?: (task: MarketingToolTaskSummary) => void;
      },
    ): Promise<MarketingToolTaskSummary | null> => {
      if (!userId || submittingRef.current || active) return null;
      submittingRef.current = true;
      setSubmitting(true);
      setError(null);
      try {
        if (await promptFirstPurchase(userId)) return null;
        if (ownerRef.current !== userId) return null;
        setTask(null);
        setTaskId(null);
        removeStorage(storageKey);
        const response = await submitGenerationCommand(
          send,
          options?.idempotencyKey ?? crypto.randomUUID(),
        );
        if (ownerRef.current !== userId) return null;
        writeStorage(storageKey, response.task.id);
        options?.onAccepted?.(response.task);
        setTask(response.task);
        setTaskId(response.task.id);
        if (response.task.status === "failed" || response.task.status === "cancelled") {
          removeStorage(storageKey);
          setError(marketingTaskErrorMessage(response.task, { failed: failedMessage }));
        }
        return response.task;
      } catch (submissionError) {
        if (ownerRef.current === userId) {
          setError(onError(submissionError));
        }
        return null;
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [active, failedMessage, storageKey, userId],
  );

  return {
    active,
    error,
    locked,
    setError,
    submitting,
    submitTask,
    task,
    taskId,
  };
}
