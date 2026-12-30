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

export function activeStudioHistoryCursors(
  data: StudioHistoryData | undefined,
): StudioHistoryPage["nextCursor"][] {
  if (!data) return [];
  const cursors: StudioHistoryPage["nextCursor"][] = [];
  data.pages.forEach((page, index) => {
    if (!page.tasks.some(isActiveStudioTask)) return;
    const pageParam = data.pageParams[index] as StudioHistoryPage["nextCursor"] | undefined;
    cursors.push(pageParam ?? null);
  });
  return cursors;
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
      const cursors = activeStudioHistoryCursors(currentData);
      if (cursors.length === 0) return;

      const controller = new AbortController();
      inFlightController = controller;
      let expectedUpdateCount = query.state.dataUpdateCount;
      try {
        const acct = accountRequest(userId, controller.signal);
        await Promise.allSettled(
          cursors.map(async (cursor) => {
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
              queryClient.setQueryData<StudioHistoryData>(queryKey, {
                ...liveData,
                pages: nextPages,
              });
              expectedUpdateCount = liveQuery.state.dataUpdateCount;
            } catch {
              return;
            }
          }),
        );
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
