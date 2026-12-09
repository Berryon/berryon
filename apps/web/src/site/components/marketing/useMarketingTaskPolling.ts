import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { ApiError } from "@/lib/api";
import { getMarketingToolTask } from "@/lib/marketing-tool-client";
import { pollTask } from "@/lib/poll-task";
import { ACTIVE_TASK_STATUSES, type MarketingToolTaskSummary } from "../../lib/marketing-tools-api";

export function isUnauthorizedMarketingRead(error: unknown) {
  return error instanceof ApiError && (error.status === 401 || error.code === "UNAUTHORIZED");
}

export function marketingHistoryReadOptions(signedIn: boolean) {
  return {
    enabled: (query: { state: { error: Error | null } }) =>
      signedIn && !isUnauthorizedMarketingRead(query.state.error),
    retry: (failures: number, error: Error) => failures < 1 && !isUnauthorizedMarketingRead(error),
  };
}

/** Keep an accepted task for the returning owner while the session is unavailable. */
export function useOwnedMarketingTask(userId: string | undefined) {
  const [accepted, setAccepted] = useState<{
    owner: string;
    task: MarketingToolTaskSummary;
  } | null>(null);
  const task = accepted && accepted.owner === userId ? accepted.task : null;
  const signedOutTaskId =
    !userId && accepted && ACTIVE_TASK_STATUSES.has(accepted.task.status) ? accepted.task.id : null;
  const setTask = useCallback(
    (next: MarketingToolTaskSummary | null) => {
      setAccepted(next && userId ? { owner: userId, task: next } : null);
    },
    [userId],
  );
  const updateTask = (next: MarketingToolTaskSummary) => {
    setAccepted((current) => (current?.task.id === next.id ? { ...current, task: next } : current));
  };
  return { task, setTask, updateTask, signedOutTaskId };
}

export function useMarketingTaskPolling({
  taskId,
  signedIn,
  onTask,
  onError,
  onUnauthorized,
}: {
  taskId: string | null;
  signedIn: boolean;
  onTask: (task: MarketingToolTaskSummary) => void;
  onError: (error: unknown) => void;
  onUnauthorized: () => void;
}) {
  const [pausedId, setPausedId] = useState<string | null>(null);
  const receiveTask = useEffectEvent((next: MarketingToolTaskSummary) => {
    if (signedIn && next.id === taskId) onTask(next);
  });
  const receiveError = useEffectEvent(onError);
  const refreshSession = useEffectEvent(onUnauthorized);
  const paused = Boolean(taskId && pausedId === taskId);

  useEffect(() => {
    if (!taskId) return;
    if (!signedIn) {
      setPausedId(taskId);
      return;
    }
    if (paused) return;
    const cancel = pollTask(
      () => getMarketingToolTask(taskId),
      receiveTask,
      (error) => {
        if (isUnauthorizedMarketingRead(error)) {
          cancel();
          setPausedId(taskId);
          refreshSession();
        } else receiveError(error);
      },
      2500,
    );
    return cancel;
  }, [taskId, signedIn, paused]);

  return { paused, resume: () => setPausedId(null) };
}
