import type { NodeFlowDocument } from "@repo/shared";
import type { Edge } from "@xyflow/react";

export function createNodeFlowCommandEdge(
  commandId: string,
  nodeId: string,
  direction: "input" | "output",
  index = 0,
): Edge {
  return {
    // Keep the original id shape for the first/single preview edge; multi-source previews need
    // unique ids so React Flow renders every command edge.
    id: index === 0 ? `${commandId}-edge` : `${commandId}-edge-${index}`,
    type: "flow",
    source: direction === "input" ? commandId : nodeId,
    target: direction === "input" ? nodeId : commandId,
    sourceHandle: "output",
    targetHandle: "input",
    data: { command: true },
    deletable: false,
    selectable: false,
    focusable: false,
    selected: false,
  };
}

/**
 * RF09 multi-source branch: one display-only command edge per selected source. `sourceIds` are
 * expected to be already deduplicated and in canvas document order; this helper preserves the
 * given order so the created edges/inputs match the preview.
 */
export interface NodeFlowCommandPreviewMenu {
  sourceIds: readonly string[];
  direction?: "input" | "output";
  variant?: "rail" | "canvas" | "input" | "output";
}

export function createNodeFlowPreviewEdges(
  commandId: string,
  menu: NodeFlowCommandPreviewMenu,
): Edge[] {
  const direction = menu.direction ?? (menu.variant === "input" ? "input" : "output");
  return menu.sourceIds.map((sourceId, index) =>
    createNodeFlowCommandEdge(commandId, sourceId, direction, index),
  );
}

export function syncNodeFlowEdgeSelection(
  previous: Edge[],
  edges: NodeFlowDocument["edges"],
  clearSelection: boolean,
): Edge[] {
  const selected = new Set(previous.filter((edge) => edge.selected).map((edge) => edge.id));
  return edges.map((edge) => ({
    ...edge,
    sourceHandle: "output",
    targetHandle: "input",
    selected: !clearSelection && selected.has(edge.id),
  }));
}

export interface NodeFlowSelectChange {
  type: "select";
  id: string;
  selected: boolean;
}

/**
 * Selection changes for a known node id set (group header click): select exactly the known ids in
 * the set and deselect every other node. Unknown ids are ignored; an already-matching selection
 * returns [] (no store update needed). Edge selections are cleared separately by
 * {@link createNodeFlowDeselectChanges}.
 */
export function createNodeFlowSelectionChanges(
  nodes: readonly { id: string; selected?: boolean }[],
  ids: readonly string[],
): NodeFlowSelectChange[] {
  const target = new Set(ids);
  const known = nodes.filter((node) => target.has(node.id));
  const selected = nodes.filter((node) => node.selected);
  if (
    known.length === selected.length &&
    selected.length > 0 &&
    selected.every((node) => target.has(node.id))
  )
    return [];
  const changes: NodeFlowSelectChange[] = [];
  for (const node of nodes) {
    const shouldSelect = target.has(node.id);
    if (Boolean(node.selected) !== shouldSelect)
      changes.push({ type: "select", id: node.id, selected: shouldSelect });
  }
  return changes;
}

/**
 * Single-node selection changes (stack gallery member, results gallery): deselect every other
 * selected node and select the target. Unknown target and already-unique selection return [].
 */
export function createNodeFlowSingleSelectionChanges(
  nodes: readonly { id: string; selected?: boolean }[],
  nodeId: string,
): NodeFlowSelectChange[] {
  const target = nodes.find((node) => node.id === nodeId);
  if (!target) return [];
  const others = nodes.filter((node) => node.selected && node.id !== nodeId);
  if (target.selected && others.length === 0) return [];
  return [
    ...others.map((node) => ({ type: "select" as const, id: node.id, selected: false })),
    { type: "select" as const, id: nodeId, selected: true },
  ];
}

/** Select-change payloads that clear every given edge selection. */
export function createNodeFlowDeselectChanges(ids: readonly string[]): NodeFlowSelectChange[] {
  return ids.map((id) => ({ type: "select" as const, id, selected: false }));
}

export interface NodeFlowSelectionTarget {
  nodes: readonly { id: string; selected?: boolean }[];
  selectedEdges: readonly string[];
  onNodesChange: (changes: NodeFlowSelectChange[]) => void;
  onEdgesChange: (changes: NodeFlowSelectChange[]) => void;
}

/** Applies a controlled single/multi node selection and clears edge selections. */
export function selectNodeFlowNodes(target: NodeFlowSelectionTarget, ids: readonly string[]): void {
  const changes = createNodeFlowSelectionChanges(target.nodes, ids);
  if (changes.length > 0) target.onNodesChange(changes);
  if (target.selectedEdges.length > 0) {
    target.onEdgesChange(createNodeFlowDeselectChanges(target.selectedEdges));
  }
}
