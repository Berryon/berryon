import type { NodeFlowNode } from "@repo/shared";
import { useReactFlow } from "@xyflow/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  getNodeFlowInsets,
  isNodeFlowChromeTight,
  NODE_FLOW_DOCK_MIN_WIDTH,
  nodeFlowInsetStyle,
} from "@/components/node-flow/chrome-insets";
import {
  INITIAL_NODE_FLOW_CHROME_STATE,
  type NodeFlowChromeEvent,
  type NodeFlowChromeState,
  reduceNodeFlowChrome,
} from "@/components/node-flow/chrome-state";
import { getNodeFlowNodeSize } from "@/lib/node-flow";
import { useAgentStore } from "@/stores/use-agent-store";

const SLIDE_MS = 200;

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function useViewportWidth() {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return width;
}

/** Glides the canvas to its new left edge when a panel docks. Dragging the divider stays direct. */
function useStageSlide(left: number) {
  const stageRef = useRef<HTMLDivElement>(null);
  const previous = useRef(left);
  useLayoutEffect(() => {
    const distance = previous.current - left;
    previous.current = left;
    if (Math.abs(distance) < 100 || prefersReducedMotion()) return;
    stageRef.current?.animate?.(
      [{ transform: `translateX(${distance}px)` }, { transform: "none" }],
      { duration: SLIDE_MS, easing: "ease-out" },
    );
  }, [left]);
  return stageRef;
}

export interface UseNodeFlowChromeOptions {
  nodes: readonly NodeFlowNode[];
  /** Locked canvas or reference picking. */
  disabled: boolean;
  onSelectNode: (nodeId: string) => void;
}

/** React state, dock insets, focus return and node locating around the chrome reducer. */
export function useNodeFlowChrome({ nodes, disabled, onSelectNode }: UseNodeFlowChromeOptions) {
  const graph = useReactFlow();
  const viewportWidth = useViewportWidth();
  const agentWidth = useAgentStore((state) => state.agentPanelWidth);
  const agentMaximized = useAgentStore((state) => state.isMaximized);
  const agentSide = useAgentStore((state) => state.agentPanelSide);
  const size = { viewportWidth, agentWidth, agentMaximized };
  const tight = isNodeFlowChromeTight(size);
  const rootRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<NodeFlowChromeState>(() => ({
    ...INITIAL_NODE_FLOW_CHROME_STATE,
    agentOpen: viewportWidth >= NODE_FLOW_DOCK_MIN_WIDTH,
    tight,
  }));
  const stateRef = useRef(state);
  /** Applies an event now and returns the next state, so callers can act on the outcome. */
  const dispatch = useCallback((event: NodeFlowChromeEvent) => {
    const next = reduceNodeFlowChrome(stateRef.current, event);
    if (next !== stateRef.current) {
      stateRef.current = next;
      setState(next);
    }
    return next;
  }, []);
  useEffect(() => {
    dispatch({ type: "set-disabled", disabled });
  }, [disabled, dispatch]);
  useLayoutEffect(() => {
    dispatch({ type: "set-tight", tight });
  }, [dispatch, tight]);

  // A panel that closes while it held focus hands it back to its opener instead of <body>.
  const previousLeft = useRef(state);
  useEffect(() => {
    const previous = previousLeft.current;
    previousLeft.current = state;
    if (!previous.left || state.left !== null) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    rootRef.current
      ?.querySelector<HTMLElement>(
        previous.playlistId
          ? `[data-playlist-open="${CSS.escape(previous.playlistId)}"]`
          : "[data-canvas-top-bar] [aria-pressed]",
      )
      ?.focus({ preventScroll: true });
  }, [state]);

  const insets = getNodeFlowInsets({
    ...size,
    agentSide,
    agentOpen: state.agentOpen,
    left: state.left,
    comments: state.commentsOpen,
  });
  const stageRef = useStageSlide(insets.agentLeft + insets.resource);

  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const locate = useCallback(
    (nodeId: string) => {
      const node = nodesRef.current.find((item) => item.id === nodeId);
      if (!node) return;
      const nodeSize = getNodeFlowNodeSize(node);
      onSelectNode(nodeId);
      void graph.setCenter(
        node.position.x + nodeSize.width / 2,
        node.position.y + nodeSize.height / 2,
        { zoom: graph.getZoom(), duration: prefersReducedMotion() ? 0 : 250 },
      );
    },
    [graph, onSelectNode],
  );

  return {
    state,
    dispatch,
    rootRef,
    stageRef,
    rootStyle: nodeFlowInsetStyle(insets),
    stacked: insets.stacked,
    labelled: insets.labelled,
    stageWidth: insets.stage,
    agentSide,
    locate,
  };
}
