import type { GenerationTaskSummary, NodeFlowNode, NodeFlowRun } from "@repo/shared";
import {
  type InfiniteData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useReactFlow } from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { quietApi, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { getNodeFlowNodeSize } from "@/lib/node-flow";
import {
  HISTORY_PAGE_SIZE,
  type HistoryPanelStatus,
  mergeHistoryTasks,
} from "@/lib/node-flow-history-insert";

/** Reopening the panel inside this window reuses the cache without a request. */
export const FLOW_HISTORY_STALE_TIME_MS = 30_000;

/**
 * Terminal transitions that land within this window (a group or batch run finishing members one
 * after another) share one refetch of the history.
 */
export const FLOW_HISTORY_INVALIDATION_DEBOUNCE_MS = 300;

/**
 * Every key carries the signed-in user: sign-out does not clear the query cache, so a different
 * account in the same SPA session must never read the previous user's history or task times.
 */
export const flowHistoryKeys = {
  all: ["node-flow", "history"] as const,
  user: (userId: string) => [...flowHistoryKeys.all, userId] as const,
  project: (userId: string, projectId: string) =>
    [...flowHistoryKeys.user(userId), projectId] as const,
  taskCreatedAt: (userId: string, taskId: string) =>
    ["node-flow", "task-created-at", userId, taskId] as const,
};

/** The current account, or null while the session is still resolving / signed out. */
export function useHistoryUserId(): string | null {
  const { data } = useSession();
  return data?.user.id ?? null;
}

export interface FlowHistory {
  tasks: GenerationTaskSummary[];
  status: HistoryPanelStatus;
  /** Cached data is on screen while a background revalidation runs. */
  refreshing: boolean;
  loadingMore: boolean;
  loadMoreFailed: boolean;
  hasMore: boolean;
  reload: () => void;
  loadMore: () => void;
  retryLoadMore: () => void;
}

interface HistoryPage {
  tasks: GenerationTaskSummary[];
  nextCursor: string | null;
}

/** Read-only reuse of the existing generation task browse route; never submits a task. */
function fetchHistoryPage(
  projectId: string,
  cursor: string | null,
  signal?: AbortSignal,
): Promise<HistoryPage> {
  // The panel owns its error UI, so a failed (re)validation must not also raise a global toast.
  return unwrap(
    quietApi.api["generation-tasks"].browse.$post(
      { json: { projectId, size: HISTORY_PAGE_SIZE, cursor, orderBy: "createdAt" } },
      { init: { signal } },
    ),
  );
}

function flattenHistoryPages(data: { pages: readonly HistoryPage[] } | undefined) {
  let tasks: GenerationTaskSummary[] = [];
  for (const page of data?.pages ?? []) tasks = mergeHistoryTasks(tasks, page.tasks);
  return tasks;
}

export function useFlowHistory(projectId: string, enabled: boolean): FlowHistory {
  const userId = useHistoryUserId();
  // Without a resolved account there is no safe cache key, so nothing is fetched or read.
  const active = enabled && userId !== null;
  const query = useInfiniteQuery({
    queryKey: flowHistoryKeys.project(userId ?? "", projectId),
    queryFn: ({ pageParam, signal }) => fetchHistoryPage(projectId, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: active,
    staleTime: FLOW_HISTORY_STALE_TIME_MS,
  });
  const data = userId === null ? undefined : query.data;
  const tasks = useMemo(() => flattenHistoryPages(data), [data]);

  let status: HistoryPanelStatus = "idle";
  if (data) status = "ready";
  // A retry re-fetches while `isError` is still true; that is loading, not the old failure.
  else if (query.isError && !query.isFetching) status = "error";
  else if (enabled) status = "loading";

  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, isRefetching } = query;
  const { fetchNextPage, refetch } = query;
  const requestMore = useCallback(
    (force: boolean) => {
      if (!active || !hasNextPage || isFetchingNextPage || isRefetching) return;
      if (isFetchNextPageError && !force) return;
      void fetchNextPage();
    },
    [active, fetchNextPage, hasNextPage, isFetchNextPageError, isFetchingNextPage, isRefetching],
  );
  const loadMore = useCallback(() => requestMore(false), [requestMore]);
  const retryLoadMore = useCallback(() => requestMore(true), [requestMore]);
  const reload = useCallback(() => {
    if (active) void refetch();
  }, [active, refetch]);

  return {
    tasks,
    status,
    refreshing: !!data && isRefetching,
    loadingMore: isFetchingNextPage,
    loadMoreFailed: isFetchNextPageError,
    hasMore: hasNextPage,
    reload,
    loadMore,
    retryLoadMore,
  };
}

const TERMINAL_RUN_STATUSES: ReadonlySet<string> = new Set(["succeeded", "failed", "cancelled"]);

/**
 * Marks the cached history stale when a generation of this canvas reaches a terminal state
 * (succeeded / failed / cancelled): that is the only point where a new task shows up in the
 * list. Intermediate states (including the local `submitting`, which precedes the server task)
 * are ignored, and terminal transitions close together are coalesced into one invalidation so a
 * group run does not refetch once per member. A closed panel has no active observer, so the
 * cache is only marked stale and the next open revalidates once.
 */
export function useFlowHistoryInvalidation(
  projectId: string,
  runs: readonly Pick<NodeFlowRun, "id" | "status">[] | undefined,
) {
  const client = useQueryClient();
  const userId = useHistoryUserId();
  const seen = useRef<{ projectId: string; statuses: Map<string, string> } | null>(null);
  const pending = useRef<{
    timer: ReturnType<typeof setTimeout>;
    queryKey: readonly string[];
  } | null>(null);

  const flush = useCallback(() => {
    const current = pending.current;
    if (!current) return;
    clearTimeout(current.timer);
    pending.current = null;
    // A pending first page has no cached data. TanStack otherwise reuses that request
    // on invalidation and its stale response can hide the newly completed run.
    const filters = { queryKey: current.queryKey, exact: true };
    void client.cancelQueries(filters).then(() => client.invalidateQueries(filters));
  }, [client]);

  // Leaving a canvas or account must not drop (or misdirect) an invalidation that is still waiting.
  // biome-ignore lint/correctness/useExhaustiveDependencies: flush when the scope changes
  useEffect(() => flush, [flush, projectId, userId]);

  useEffect(() => {
    if (!runs) return;
    const statuses = new Map(runs.map((run) => [run.id, run.status]));
    const previous = seen.current;
    seen.current = { projectId, statuses };
    // The first observation of a canvas is a baseline, not a change.
    if (!previous || previous.projectId !== projectId || userId === null) return;
    let finished = false;
    for (const [id, status] of statuses) {
      if (TERMINAL_RUN_STATUSES.has(status) && previous.statuses.get(id) !== status)
        finished = true;
    }
    if (!finished) return;
    const queryKey = flowHistoryKeys.project(userId, projectId);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = {
      queryKey,
      timer: setTimeout(flush, FLOW_HISTORY_INVALIDATION_DEBOUNCE_MS),
    };
  }, [flush, projectId, runs, userId]);
}

/**
 * Creation time of one generation task. Served from the cached history pages when present,
 * otherwise one status lookup; a task never changes its creation time, so it is cached forever.
 */
export function useGenerationTaskCreatedAt(taskId: string | null | undefined): string | null {
  const client = useQueryClient();
  const userId = useHistoryUserId();
  const query = useQuery({
    queryKey: flowHistoryKeys.taskCreatedAt(userId ?? "", taskId ?? ""),
    enabled: !!taskId && userId !== null,
    staleTime: Number.POSITIVE_INFINITY,
    initialData: () => {
      if (userId === null) return undefined;
      // Only this account's pages: another user's cached history is never a source.
      for (const [, data] of client.getQueriesData<InfiniteData<HistoryPage, string | null>>({
        queryKey: flowHistoryKeys.user(userId),
      })) {
        const task = flattenHistoryPages(data).find((item) => item.id === taskId);
        if (task) return task.createdAt;
      }
      return undefined;
    },
    queryFn: async () => {
      const { tasks } = await unwrap(
        quietApi.api["generation-tasks"].status.$post({
          json: { taskIds: [taskId as string], includePayload: false },
        }),
      );
      return tasks.find((item) => item.id === taskId)?.createdAt ?? null;
    },
  });
  return userId !== null && taskId ? (query.data ?? null) : null;
}

export type FlowRailPanel = "search" | "history";

/**
 * Owns the two rail overlays (node search + generation history) so the page only wires
 * handles. Locating a node only changes React Flow selection and viewport, never the
 * persisted document.
 */
export function useFlowRailPanels(
  nodes: readonly NodeFlowNode[],
  disabled: boolean,
  onOpen: () => void,
  onSelectNode?: (nodeId: string) => void,
) {
  const graph = useReactFlow();
  const [panel, setPanel] = useState<FlowRailPanel | null>(null);

  const open = useCallback(
    (next: FlowRailPanel) => {
      if (disabled) return;
      onOpen();
      setPanel((current) => (current === next ? null : next));
    },
    [disabled, onOpen],
  );
  const close = useCallback(() => setPanel(null), []);
  useEffect(() => {
    if (disabled) setPanel(null);
  }, [disabled]);

  const locate = useCallback(
    (nodeId: string) => {
      const node = nodes.find((item) => item.id === nodeId);
      if (!node) return;
      const size = getNodeFlowNodeSize(node);
      if (onSelectNode) onSelectNode(nodeId);
      else
        graph.setNodes((current) =>
          current.map((item) => ({ ...item, selected: item.id === nodeId })),
        );
      void graph.setCenter(node.position.x + size.width / 2, node.position.y + size.height / 2, {
        zoom: graph.getZoom(),
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250,
      });
    },
    [graph, nodes, onSelectNode],
  );

  return { panel, open, close, locate };
}
