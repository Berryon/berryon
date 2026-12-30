import { useEffect, useMemo, useRef } from "react";
import { accountRequest } from "@/lib/auth-client";
import { queryClient } from "@/lib/query-client";
import { getStudioHistoryPage, type StudioHistoryPage } from "./studio-api";
import {
  isActiveStudioTask,
  mergeStudioHistoryPoll,
  type StudioHistoryData,
} from "./studio-history-merge";

export const STUDIO_HISTORY_POLL_INTERVAL_MS = 5000;

export function studioHistoryQueryKey(userId: string | undefined) {
  return ["marketing-history", "studio", userId] as const;
}

function activeStudioHistoryPages(data: StudioHistoryData | undefined) {
  return (data?.pages ?? []).flatMap((page, index) => {
    const activeIds = page.tasks.filter(isActiveStudioTask).map((task) => task.id);
    if (activeIds.length === 0) return [];
    const cursor = data?.pageParams[index] as StudioHistoryPage["nextCursor"] | undefined;
    return [{ cursor, activeIds }];
  });
}

export function useStudioHistoryPoll({
  userId,
  data,
}: {
  userId: string | undefined;
  data: StudioHistoryData | undefined;
}) {
  const hasActivePage = useMemo(
    () => Boolean(userId && data?.pages.some((page) => page.tasks.some(isActiveStudioTask))),
    [data, userId],
  );
  const latestUserIdRef = useRef(userId);
  latestUserIdRef.current = userId;

  useEffect(() => {
    if (!userId || !hasActivePage) return;
    const queryKey = studioHistoryQueryKey(userId);
    let disposed = false;
    let intervalId: ReturnType<typeof setInterval> | undefined;
    let inFlightController: AbortController | null = null;

    const pollActivePages = async () => {
      if (disposed || inFlightController) return;
      if (document.visibilityState === "hidden") return;
      if (latestUserIdRef.current !== userId) return;
      const query = queryClient.getQueryCache().find({ queryKey });
      if (!query || query.state.fetchStatus === "fetching") return;
      const currentData = query.state.data as StudioHistoryData | undefined;
      const activePages = activeStudioHistoryPages(currentData);
      if (activePages.length === 0) return;

      const controller = new AbortController();
      inFlightController = controller;
      let expectedUpdateCount = query.state.dataUpdateCount;
      let activeTaskMissing = false;
      try {
        const acct = accountRequest(userId, controller.signal);
        await Promise.allSettled(
          activePages.map(async ({ cursor, activeIds }) => {
            try {
              const result = await getStudioHistoryPage(
                { limit: 12, cursor: cursor ?? undefined },
                { headers: acct.headers, init: acct.init },
              );
              if (disposed || controller.signal.aborted) return;
              if (latestUserIdRef.current !== userId) return;
              const liveQuery = queryClient.getQueryCache().find({ queryKey });
              if (!liveQuery || liveQuery !== query) return;
              if (liveQuery.state.fetchStatus === "fetching") return;
              if (liveQuery.state.dataUpdateCount !== expectedUpdateCount) return;
              const liveData = liveQuery.state.data as StudioHistoryData | undefined;
              if (!liveData) return;
              const nextPages = mergeStudioHistoryPoll(liveData.pages, [result]);
              queryClient.setQueryData<StudioHistoryData>(
                queryKey,
                { ...liveData, pages: nextPages },
                { updatedAt: liveQuery.state.dataUpdatedAt },
              );
              expectedUpdateCount = liveQuery.state.dataUpdateCount;
              const returned = new Set(result.tasks.map((task) => task.id));
              if (activeIds.some((id) => !returned.has(id))) activeTaskMissing = true;
            } catch {
              return;
            }
          }),
        );
        if (activeTaskMissing && !disposed && query.state.dataUpdateCount === expectedUpdateCount) {
          await queryClient.refetchQueries({ queryKey, exact: true });
        }
      } finally {
        if (inFlightController === controller) inFlightController = null;
      }
    };

    const startTimer = () => {
      if (disposed || intervalId !== undefined) return;
      intervalId = setInterval(() => {
        void pollActivePages();
      }, STUDIO_HISTORY_POLL_INTERVAL_MS);
    };
    const stopTimer = () => {
      if (intervalId === undefined) return;
      clearInterval(intervalId);
      intervalId = undefined;
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") stopTimer();
      else startTimer();
    };

    if (document.visibilityState !== "hidden") startTimer();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      disposed = true;
      stopTimer();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      inFlightController?.abort();
      inFlightController = null;
    };
  }, [hasActivePage, userId]);
}
