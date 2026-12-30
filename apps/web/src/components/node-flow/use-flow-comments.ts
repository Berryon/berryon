import type { ReviewAnchor, ReviewThread } from "@repo/shared";
import { type InternalNode, useReactFlow, useStoreApi } from "@xyflow/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReviewTab } from "@/components/review/review-threads";
import { useProjectReview } from "@/hooks/use-project-review";
import {
  createFlowAnchor,
  type FlowNodeRect,
  nextFlowNodePoint,
  resolveFlowAnchor,
  topFlowNodeAt,
} from "@/lib/flow-comment-anchors";

const MIN_READABLE_ZOOM = 0.4;

export function toFlowNodeRect(node: InternalNode | undefined): FlowNodeRect | undefined {
  if (!node || node.hidden) return undefined;
  const { positionAbsolute, z } = node.internals;
  return {
    id: node.id,
    ...positionAbsolute,
    z,
    width: node.measured.width ?? node.width ?? 0,
    height: node.measured.height ?? node.height ?? 0,
  };
}

const afterLayout = (run: () => void) =>
  requestAnimationFrame(() => requestAnimationFrame(() => run()));

export interface FlowCommentsOptions {
  projectId: string;
  token?: string;
  nodes: readonly { id: string }[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suspended?: boolean;
  onStart?: () => void;
}

export function useFlowComments({
  projectId,
  token,
  nodes,
  open,
  onOpenChange,
  suspended = false,
  onStart,
}: FlowCommentsOptions) {
  const graph = useReactFlow();
  const store = useStoreApi();
  const review = useProjectReview({ projectId, token, includeDocument: false }, undefined, true);
  const [picking, setPicking] = useState(false);
  const [anchor, setAnchor] = useState<ReviewAnchor | null>(null);
  const [selectedThread, setSelectedThread] = useState<string>();
  const [tab, setTab] = useState<ReviewTab>("open");
  const nodeIds = useMemo(() => new Set(nodes.map(({ id }) => id)), [nodes]);
  const threads = review.data?.threads;
  const openThreads = useMemo(() => (threads ?? []).filter(({ resolved }) => !resolved), [threads]);
  const canComment = review.data?.viewer.canComment === true;

  useEffect(() => {
    if (!suspended) return;
    setPicking(false);
    setAnchor(null);
  }, [suspended]);

  const isRemoved = useCallback(
    ({ shapeId }: ReviewAnchor) => shapeId !== undefined && !nodeIds.has(shapeId),
    [nodeIds],
  );
  const rectOf = (id: string | undefined) =>
    id ? toFlowNodeRect(store.getState().nodeLookup.get(id)) : undefined;
  const center = (thread: ReviewThread) => {
    if (isRemoved(thread.anchor)) return;
    afterLayout(() => {
      const point = resolveFlowAnchor(thread.anchor, rectOf(thread.anchor.shapeId));
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      void graph.setCenter(point.x, point.y, {
        zoom: Math.max(graph.getZoom(), MIN_READABLE_ZOOM),
        duration: still ? 0 : 250,
      });
    });
  };
  const start = (next: ReviewAnchor) => {
    onStart?.();
    setAnchor(next);
  };
  const stop = () => {
    setPicking(false);
    setAnchor(null);
  };

  return {
    projectId,
    review,
    open,
    picking,
    anchor,
    selectedThread,
    tab,
    setTab,
    openThreads,
    count: openThreads.length,
    canComment,
    isRemoved,
    toggle: () => onOpenChange(!open),
    close: () => onOpenChange(false),
    stop,
    closeForm: () => setAnchor(null),
    togglePicking: () => {
      if (picking) {
        stop();
        return;
      }
      if (suspended || !canComment) return;
      onStart?.();
      setAnchor(null);
      setPicking(true);
      if (window.matchMedia("(max-width: 767px)").matches) onOpenChange(false);
    },
    pickAt: (screen?: { x: number; y: number }) => {
      const pane = store.getState().domNode?.getBoundingClientRect();
      const at = screen ?? {
        x: (pane?.x ?? 0) + (pane?.width ?? 0) / 2,
        y: (pane?.y ?? 0) + (pane?.height ?? 0) / 2,
      };
      const point = graph.screenToFlowPosition(at, { snapToGrid: false });
      const rects = [...store.getState().nodeLookup.values()].flatMap(
        (node) => toFlowNodeRect(node) ?? [],
      );
      start(createFlowAnchor(point, topFlowNodeAt(point, rects)));
    },
    commentOnNode: (nodeId: string, screen?: { x: number; y: number }) => {
      const rect = rectOf(nodeId);
      if (!rect) return;
      const taken = openThreads.filter((thread) => thread.anchor.shapeId === nodeId).length;
      const point = screen
        ? graph.screenToFlowPosition(screen, { snapToGrid: false })
        : nextFlowNodePoint(rect, taken, graph.getZoom());
      setPicking(false);
      start(createFlowAnchor(point, rect));
    },
    openThread: (thread: ReviewThread) => {
      setAnchor(null);
      setTab(thread.resolved ? "resolved" : "open");
      setSelectedThread(thread.id);
      onOpenChange(true);
      center(thread);
      afterLayout(() =>
        document
          .querySelector<HTMLElement>(`[data-review-thread="${CSS.escape(thread.id)}"]`)
          ?.focus(),
      );
    },
    selectThread: (id: string) => {
      setSelectedThread(id);
      const thread = threads?.find((item) => item.id === id);
      if (thread) center(thread);
    },
    locate: (thread: ReviewThread) => {
      setSelectedThread(thread.id);
      if (window.matchMedia("(max-width: 639px)").matches) onOpenChange(false);
      center(thread);
    },
  };
}
export type FlowComments = ReturnType<typeof useFlowComments>;
