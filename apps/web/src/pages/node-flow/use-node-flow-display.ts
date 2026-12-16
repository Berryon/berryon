import type { NodeFlowDocument } from "@repo/shared";
import { useMemo } from "react";
import { getNodeFlowCollapsedMemberIds } from "@/lib/node-flow-stacks";
import type { useNodeFlowEditor } from "./use-node-flow-editor";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;

export interface NodeFlowCanvasDisplayArgs {
  document: NodeFlowDocument;
  editor: NodeFlowEditor;
  showEdges: boolean;
}

/**
 * Hide collapsed stack members and edges via controlled props so selection-only renders
 * preserve visibility. The stack overlay draws proxy edges for hidden connections.
 */
export function useNodeFlowCanvasDisplay({
  document,
  editor,
  showEdges,
}: NodeFlowCanvasDisplayArgs) {
  const collapsedStackMemberIds = useMemo(
    () => getNodeFlowCollapsedMemberIds(document),
    [document],
  );
  const displayNodes = useMemo(
    () =>
      editor.nodes.map((node) =>
        collapsedStackMemberIds.has(node.id) ? { ...node, hidden: true, selected: false } : node,
      ),
    [collapsedStackMemberIds, editor.nodes],
  );
  const displayEdges = useMemo(
    () =>
      editor.edges.map((edge) => ({
        ...edge,
        type: "flow" as const,
        hidden:
          !showEdges ||
          collapsedStackMemberIds.has(edge.source) ||
          collapsedStackMemberIds.has(edge.target),
      })),
    [collapsedStackMemberIds, editor.edges, showEdges],
  );
  return { collapsedStackMemberIds, displayNodes, displayEdges };
}
