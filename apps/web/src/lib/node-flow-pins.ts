import {
  NODE_FLOW_PIN_COLORS,
  type NodeFlowNode,
  type NodeFlowNodePin,
  type NodeFlowPinColor,
} from "@repo/shared";

export interface NodeFlowPinGroup {
  color: NodeFlowPinColor;
  count: number;
  nodeIds: string[];
}

const PIN_COLORS = new Set<string>(NODE_FLOW_PIN_COLORS);

/**
 * Pure helpers for node pin markers (matrix OR13) on /flows.
 *
 * Pins are persisted on the node document (`node.pin`); these helpers only read them and return new
 * values, so callers can group, count and cycle pinned nodes without touching the document.
 * Malformed pins (non-object, unknown color) are treated as unpinned instead of throwing.
 */
export function getNodeFlowPin(
  node: Pick<NodeFlowNode, "pin"> | null | undefined,
): NodeFlowNodePin | null {
  const pin = node?.pin;
  if (!pin || typeof pin !== "object") return null;
  const color = (pin as { color?: unknown }).color;
  if (typeof color !== "string" || !PIN_COLORS.has(color)) return null;
  return { color: color as NodeFlowPinColor };
}

/** Groups pinned nodes in the frozen color order, keeping nodeIds in document order. */
export function groupNodeFlowPins(
  nodes: readonly NodeFlowNode[] | null | undefined,
): NodeFlowPinGroup[] {
  if (!Array.isArray(nodes)) return [];
  const nodeIdsByColor = new Map<NodeFlowPinColor, string[]>();
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    const pin = getNodeFlowPin(node);
    if (!pin) continue;
    const nodeIds = nodeIdsForPinColor(nodeIdsByColor, pin.color);
    nodeIds.push(node.id);
  }
  const groups: NodeFlowPinGroup[] = [];
  for (const color of NODE_FLOW_PIN_COLORS) {
    const nodeIds = nodeIdsByColor.get(color);
    if (!nodeIds || nodeIds.length === 0) continue;
    groups.push({ color, count: nodeIds.length, nodeIds });
  }
  return groups;
}

/**
 * Cycle helper for "next pinned node" navigation of one color.
 *
 * `afterNodeId` is the currently focused/last located pinned node: the next same-colored node is
 * returned, wrapping from the last to the first. A missing/unknown `afterNodeId` returns the first
 * pinned node of that color; no node with that color returns null.
 */
export function nextPinnedNodeId(
  nodes: readonly NodeFlowNode[] | null | undefined,
  color: NodeFlowPinColor,
  afterNodeId: string | null = null,
): string | null {
  if (!Array.isArray(nodes)) return null;
  if (!PIN_COLORS.has(color)) return null;
  const nodeIds: string[] = [];
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    const pin = getNodeFlowPin(node);
    if (pin?.color === color) nodeIds.push(node.id);
  }
  const [first] = nodeIds;
  if (!first) return null;
  if (!afterNodeId) return first;
  const index = nodeIds.indexOf(afterNodeId);
  if (index === -1) return first;
  return nodeIds[(index + 1) % nodeIds.length];
}

/** Number of nodes with a valid pin marker. */
export function getPinnedNodeCount(nodes: readonly NodeFlowNode[] | null | undefined): number {
  if (!Array.isArray(nodes)) return 0;
  let count = 0;
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    if (getNodeFlowPin(node)) count += 1;
  }
  return count;
}

function nodeIdsForPinColor(
  nodeIdsByColor: Map<NodeFlowPinColor, string[]>,
  color: NodeFlowPinColor,
): string[] {
  const existing = nodeIdsByColor.get(color);
  if (existing) return existing;
  const created: string[] = [];
  nodeIdsByColor.set(color, created);
  return created;
}
