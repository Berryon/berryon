import {
  NODE_FLOW_LAYOUT_DEFAULT_GAP,
  type NodeFlowAutoLayoutMode,
  type NodeFlowLayoutNode,
  type NodeFlowLayoutResult,
} from "./node-flow-layout-types";

const MAX_GAP = 1_000;
const DEFAULT_MODE: NodeFlowAutoLayoutMode = "grid";

/**
 * Deterministic multi-selection auto layout for the /flows canvas.
 *
 * Behavior contracts:
 * - Nodes with a duplicate id keep their first occurrence; nodes whose x/y/width/height are not
 *   finite numbers, or whose id is not a string, are ignored (they cannot be laid out safely).
 * - Ordering is derived from the node geometry, never from the caller's array order:
 *   row sorts by x then y; column and grid sort by y then x. Identical coordinates fall back to the
 *   id so shuffled input still produces identical positions.
 * - The top-left anchor of the selection (min x / min y) is preserved.
 * - Gap is normalized: non-finite values use NODE_FLOW_LAYOUT_DEFAULT_GAP and the result is clamped
 *   to 0..1000. Negative node dimensions are treated as 0 so a malformed size cannot move later
 *   nodes backwards.
 * - The returned array follows the caller's (deduplicated, valid) input order, one result per
 *   surviving node, and neither the input array nor its nodes are mutated.
 * - An unknown runtime mode falls back to grid instead of throwing.
 */
export function computeNodeFlowLayout(
  nodes: readonly NodeFlowLayoutNode[],
  mode: NodeFlowAutoLayoutMode,
  gap: number,
): NodeFlowLayoutResult[] {
  if (!Array.isArray(nodes)) return [];

  const usable: NodeFlowLayoutNode[] = [];
  const seen = new Set<string>();
  for (const node of nodes) {
    if (!isUsableNode(node) || seen.has(node.id)) continue;
    seen.add(node.id);
    usable.push({
      id: node.id,
      x: node.x,
      y: node.y,
      width: Math.max(0, node.width),
      height: Math.max(0, node.height),
    });
  }
  if (usable.length === 0) return [];

  if (usable.length === 1) {
    const [only] = usable;
    return [{ id: only.id, x: only.x, y: only.y }];
  }

  const safeMode = normalizeMode(mode);
  const safeGap = normalizeGap(gap);
  const anchorX = Math.min(...usable.map((node) => node.x));
  const anchorY = Math.min(...usable.map((node) => node.y));
  const sorted = sortForMode(usable, safeMode);
  const positions = new Map<string, NodeFlowLayoutResult>();

  if (safeMode === "row") {
    let cursorX = anchorX;
    for (const node of sorted) {
      positions.set(node.id, { id: node.id, x: cursorX, y: anchorY });
      cursorX += node.width + safeGap;
    }
  } else if (safeMode === "column") {
    let cursorY = anchorY;
    for (const node of sorted) {
      positions.set(node.id, { id: node.id, x: anchorX, y: cursorY });
      cursorY += node.height + safeGap;
    }
  } else {
    const columns = Math.ceil(Math.sqrt(sorted.length));
    const cellWidth = Math.max(...usable.map((node) => node.width));
    const cellHeight = Math.max(...usable.map((node) => node.height));
    for (const [index, node] of sorted.entries()) {
      const column = index % columns;
      const row = Math.floor(index / columns);
      positions.set(node.id, {
        id: node.id,
        x: anchorX + column * (cellWidth + safeGap),
        y: anchorY + row * (cellHeight + safeGap),
      });
    }
  }

  return usable.map((node) => {
    const position = positions.get(node.id);
    // Every usable node is placed above; the fallback keeps the function total for safety.
    return position ? { ...position } : { id: node.id, x: node.x, y: node.y };
  });
}

function isUsableNode(node: NodeFlowLayoutNode | null | undefined): node is NodeFlowLayoutNode {
  if (!node || typeof node !== "object") return false;
  if (typeof node.id !== "string") return false;
  return (
    Number.isFinite(node.x) &&
    Number.isFinite(node.y) &&
    Number.isFinite(node.width) &&
    Number.isFinite(node.height)
  );
}

function normalizeMode(mode: NodeFlowAutoLayoutMode): NodeFlowAutoLayoutMode {
  if (mode === "row" || mode === "column" || mode === "grid") return mode;
  return DEFAULT_MODE;
}

function normalizeGap(gap: number): number {
  if (!Number.isFinite(gap)) return NODE_FLOW_LAYOUT_DEFAULT_GAP;
  return Math.min(MAX_GAP, Math.max(0, gap));
}

function compareIds(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function sortForMode(
  nodes: readonly NodeFlowLayoutNode[],
  mode: NodeFlowAutoLayoutMode,
): NodeFlowLayoutNode[] {
  return [...nodes].sort((left, right) => {
    if (mode === "row") {
      return left.x - right.x || left.y - right.y || compareIds(left.id, right.id);
    }
    return left.y - right.y || left.x - right.x || compareIds(left.id, right.id);
  });
}
