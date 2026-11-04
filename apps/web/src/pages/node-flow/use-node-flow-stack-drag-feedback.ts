import type { NodeFlowDocument } from "@repo/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  type NodeFlowStackDragPoint,
  type NodeFlowStackDropFeedback,
  resolveNodeFlowStackDropFeedback,
} from "@/lib/node-flow-stack-drag";

/** Minimal React Flow node shape needed to derive the drag centers (same math as drag stop). */
export interface NodeFlowStackDragDisplayNode {
  id: string;
  position: { x: number; y: number };
  measured?: { width?: number; height?: number } | null;
  width?: number | null;
  height?: number | null;
}

export function toNodeFlowStackDragPoints(
  nodes: readonly NodeFlowStackDragDisplayNode[],
): NodeFlowStackDragPoint[] {
  return nodes.map((node) => ({
    id: node.id,
    center: {
      x: node.position.x + (node.measured?.width ?? node.width ?? 0) / 2,
      y: node.position.y + (node.measured?.height ?? node.height ?? 0) / 2,
    },
  }));
}

export interface NodeFlowStackDragFeedbackController {
  /** Target stack under the current drag plus whether releasing there is accepted. */
  feedback: NodeFlowStackDropFeedback | null;
  update: (nodes: readonly NodeFlowStackDragDisplayNode[]) => void;
  clear: () => void;
}

/**
 * Live drop target for the OR10 drag feedback. `onNodeDrag` fires on every pointer move, so the
 * controller only re-renders when the resolved target/reason actually changes; the drop itself is
 * still committed once by the existing drag-stop path.
 */
export function useNodeFlowStackDragFeedback(
  document: NodeFlowDocument,
): NodeFlowStackDragFeedbackController {
  const [feedback, setFeedback] = useState<NodeFlowStackDropFeedback | null>(null);
  const lastKey = useRef("");
  const update = useCallback(
    (nodes: readonly NodeFlowStackDragDisplayNode[]) => {
      const next = resolveNodeFlowStackDropFeedback(document, toNodeFlowStackDragPoints(nodes));
      const key = next
        ? `${next.stackId}|${next.eligible ? "1" : "0"}|${next.reason ?? ""}|${next.acceptedCount}`
        : "";
      if (key === lastKey.current) return;
      lastKey.current = key;
      setFeedback(next);
    },
    [document],
  );
  const clear = useCallback(() => {
    if (lastKey.current === "") return;
    lastKey.current = "";
    setFeedback(null);
  }, []);
  // A pointerup outside the canvas (or a window blur) can end the gesture without a drag stop;
  // clear the hint so it never sticks around into the next interaction.
  useEffect(() => {
    if (!feedback) return;
    const handleEnd = () => clear();
    window.addEventListener("pointerup", handleEnd);
    window.addEventListener("blur", handleEnd);
    return () => {
      window.removeEventListener("pointerup", handleEnd);
      window.removeEventListener("blur", handleEnd);
    };
  }, [clear, feedback]);
  return { feedback, update, clear };
}
