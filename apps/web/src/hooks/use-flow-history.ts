import type { GenerationTaskSummary, NodeFlowNode } from "@repo/shared";
import { useReactFlow } from "@xyflow/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, unwrap } from "@/lib/api";
import { getNodeFlowNodeSize } from "@/lib/node-flow";
import {
  HISTORY_PAGE_SIZE,
  type HistoryPanelStatus,
  mergeHistoryTasks,
} from "@/lib/node-flow-history-insert";

export interface FlowHistory {
  tasks: GenerationTaskSummary[];
  status: HistoryPanelStatus;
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
function fetchHistoryPage(projectId: string, cursor: string | null): Promise<HistoryPage> {
  return unwrap(
    api.api["generation-tasks"].browse.$post({
      json: { projectId, size: HISTORY_PAGE_SIZE, cursor, orderBy: "createdAt" },
    }),
  );
}

export function useFlowHistory(projectId: string, enabled: boolean): FlowHistory {
  const [tasks, setTasks] = useState<GenerationTaskSummary[]>([]);
  const [status, setStatus] = useState<HistoryPanelStatus>("idle");
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const epoch = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      epoch.current += 1;
    };
  }, []);

  const loadFirstPage = useCallback((projectId: string) => {
    const current = ++epoch.current;
    setTasks([]);
    setStatus("loading");
    setNextCursor(null);
    setLoadingMore(false);
    setLoadMoreFailed(false);
    void (async () => {
      try {
        const page = await fetchHistoryPage(projectId, null);
        if (!mounted.current || epoch.current !== current) return;
        setTasks(page.tasks);
        setNextCursor(page.nextCursor);
        setStatus("ready");
      } catch {
        if (!mounted.current || epoch.current !== current) return;
        setStatus("error");
      }
    })();
  }, []);

  useEffect(() => {
    if (!enabled) {
      epoch.current += 1;
      return;
    }
    loadFirstPage(projectId);
  }, [enabled, loadFirstPage, projectId]);

  const reload = useCallback(() => {
    if (enabled) loadFirstPage(projectId);
  }, [enabled, loadFirstPage, projectId]);

  const requestMore = useCallback(
    (force: boolean) => {
      if (!enabled || status !== "ready" || !nextCursor || loadingMore) return;
      if (loadMoreFailed && !force) return;
      const current = epoch.current;
      setLoadingMore(true);
      setLoadMoreFailed(false);
      void (async () => {
        try {
          const page = await fetchHistoryPage(projectId, nextCursor);
          if (!mounted.current || epoch.current !== current) return;
          setTasks((previous) => mergeHistoryTasks(previous, page.tasks));
          setNextCursor(page.nextCursor);
          setLoadingMore(false);
        } catch {
          if (!mounted.current || epoch.current !== current) return;
          setLoadingMore(false);
          setLoadMoreFailed(true);
        }
      })();
    },
    [enabled, loadingMore, loadMoreFailed, nextCursor, projectId, status],
  );

  const loadMore = useCallback(() => requestMore(false), [requestMore]);
  const retryLoadMore = useCallback(() => requestMore(true), [requestMore]);

  return {
    tasks,
    status,
    loadingMore,
    loadMoreFailed,
    hasMore: nextCursor !== null,
    reload,
    loadMore,
    retryLoadMore,
  };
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
