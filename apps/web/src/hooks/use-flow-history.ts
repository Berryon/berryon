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
import { getNodeFlowNodeSize } from "@/lib/node-flow";
import {
  HISTORY_PAGE_SIZE,
  type HistoryPanelStatus,
  mergeHistoryTasks,
} from "@/lib/node-flow-history-insert";

/** Reopening the panel inside this window reuses the cache without a request. */
export const FLOW_HISTORY_STALE_TIME_MS = 30_000;

export const flowHistoryKeys = {
  all: ["node-flow", "history"] as const,
  project: (projectId: string) => [...flowHistoryKeys.all, projectId] as const,
  taskCreatedAt: (taskId: string) => ["node-flow", "task-created-at", taskId] as const,
};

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
  const query = useInfiniteQuery({
    queryKey: flowHistoryKeys.project(projectId),
    queryFn: ({ pageParam, signal }) => fetchHistoryPage(projectId, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
    staleTime: FLOW_HISTORY_STALE_TIME_MS,
  });
  const tasks = useMemo(() => flattenHistoryPages(query.data), [query.data]);

  let status: HistoryPanelStatus = "idle";
  if (query.data) status = "ready";
  else if (query.isError) status = "error";
  else if (enabled) status = "loading";

  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, isRefetching } = query;
  const { fetchNextPage, refetch } = query;
  const requestMore = useCallback(
    (force: boolean) => {
      if (!enabled || !hasNextPage || isFetchingNextPage || isRefetching) return;
      if (isFetchNextPageError && !force) return;
      void fetchNextPage();
    },
    [enabled, fetchNextPage, hasNextPage, isFetchNextPageError, isFetchingNextPage, isRefetching],
  );
  const loadMore = useCallback(() => requestMore(false), [requestMore]);
  const retryLoadMore = useCallback(() => requestMore(true), [requestMore]);
  const reload = useCallback(() => {
    if (enabled) void refetch();
  }, [enabled, refetch]);

  return {
    tasks,
    status,
    refreshing: !!query.data && isRefetching,
    loadingMore: isFetchingNextPage,
    loadMoreFailed: isFetchNextPageError,
    hasMore: hasNextPage,
    reload,
    loadMore,
    retryLoadMore,
  };
}

/**
 * Marks the cached history stale whenever a generation of this canvas changes state (submitted,
 * running, finished), so the next open - or the open panel right now - shows the new task. A
 * closed panel keeps its observer disabled, so the refetch simply happens on the next open.
 */
export function useFlowHistoryInvalidation(
  projectId: string,
  runs: readonly Pick<NodeFlowRun, "id" | "status">[] | undefined,
) {
  const client = useQueryClient();
  const seen = useRef<{ projectId: string; statuses: Map<string, string> } | null>(null);
  useEffect(() => {
    if (!runs) return;
    const statuses = new Map(runs.map((run) => [run.id, run.status]));
    const previous = seen.current;
    seen.current = { projectId, statuses };
    // The first observation of a canvas is a baseline, not a change.
    if (!previous || previous.projectId !== projectId) return;
    for (const [id, status] of statuses) {
      if (previous.statuses.get(id) === status) continue;
      void client.invalidateQueries({ queryKey: flowHistoryKeys.project(projectId) });
      return;
    }
  }, [client, projectId, runs]);
}

/**
 * Creation time of one generation task. Served from the cached history pages when present,
 * otherwise one status lookup; a task never changes its creation time, so it is cached forever.
 */
export function useGenerationTaskCreatedAt(taskId: string | null | undefined): string | null {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: flowHistoryKeys.taskCreatedAt(taskId ?? ""),
    enabled: !!taskId,
    staleTime: Number.POSITIVE_INFINITY,
    initialData: () => {
      for (const [, data] of client.getQueriesData<InfiniteData<HistoryPage, string | null>>({
        queryKey: flowHistoryKeys.all,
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
  return query.data ?? null;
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
