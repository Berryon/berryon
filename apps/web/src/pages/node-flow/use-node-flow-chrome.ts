import type { NodeFlowNode } from "@repo/shared";
import { useReactFlow } from "@xyflow/react";
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  computeNodeFlowChromeLayout,
  type NodeFlowChromeLayout,
  nodeFlowChromeStyle,
} from "@/components/node-flow/chrome-layout";
import {
  INITIAL_NODE_FLOW_CHROME_STATE,
  type NodeFlowChromeEvent,
  type NodeFlowChromeState,
  reduceNodeFlowChrome,
} from "@/components/node-flow/chrome-state";
import { getNodeFlowNodeSize } from "@/lib/node-flow";

function useElementSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 1440, height: 900 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const read = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0)
        setSize((current) =>
          current.width === rect.width && current.height === rect.height
            ? current
            : { width: rect.width, height: rect.height },
        );
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

export interface UseNodeFlowChromeOptions {
  nodes: readonly NodeFlowNode[];
  /** Locked canvas or reference picking. */
  disabled: boolean;
  minimap: boolean;
  onSelectNode: (nodeId: string) => void;
}

/**
 * Owns the canvas chrome panels: one left panel, the film drawer and its tab, one top-right
 * popover, and the Flow Agent drawer, plus the layout variables that keep them apart. The
 * reducer in chrome-state.ts holds every rule; this hook only adds React state, focus return and
 * node locating.
 */
export function useNodeFlowChrome({
  nodes,
  disabled,
  minimap,
  onSelectNode,
}: UseNodeFlowChromeOptions) {
  const graph = useReactFlow();
  const rootRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<NodeFlowChromeState>(INITIAL_NODE_FLOW_CHROME_STATE);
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

  // A panel that closes while it held focus (Escape, its close button) hands focus back to the
  // rail button that opened it instead of dropping it on <body>.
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
          : `[data-rail-panel="${previous.left}"]`,
      )
      ?.focus({ preventScroll: true });
  }, [state]);

  const size = useElementSize(rootRef);
  const layout: NodeFlowChromeLayout = computeNodeFlowChromeLayout({
    width: size.width,
    height: size.height,
    filmOpen: state.filmOpen,
    minimap,
  });

  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const locate = useCallback(
    (nodeId: string) => {
      const node = nodesRef.current.find((item) => item.id === nodeId);
      if (!node) return;
      const size = getNodeFlowNodeSize(node);
      const zoom = graph.getZoom();
      const offset = stateRef.current.filmOpen ? layout.filmHeight / (2 * zoom) : 0;
      onSelectNode(nodeId);
      void graph.setCenter(
        node.position.x + size.width / 2,
        node.position.y + size.height / 2 + offset,
        {
          zoom,
          duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250,
        },
      );
    },
    [graph, onSelectNode, layout.filmHeight],
  );

  return {
    state,
    dispatch,
    layout,
    rootRef,
    rootStyle: nodeFlowChromeStyle(layout),
    locate,
  };
}
