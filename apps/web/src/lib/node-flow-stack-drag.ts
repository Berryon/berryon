import { NODE_FLOW_STACK_MAX_MEMBERS, type NodeFlowDocument } from "@repo/shared";
import { getNodeFlowStackFrames, type NodeFlowStackBounds } from "./node-flow-stacks";

export interface NodeFlowStackDragPoint {
  id: string;
  center: { x: number; y: number };
}

export interface NodeFlowStackDragTarget {
  stackId: string;
  nodeIds: string[];
}

export interface NodeFlowStackDragOutOptions {
  margin?: number;
}

const DEFAULT_DRAG_OUT_MARGIN = 24;

/**
 * Shared plan between the live drag feedback and the drag-stop merge (matrix OR10).
 *
 * Only "free" dragged nodes (known, not grouped, not in any stack) can be added — this mirrors
 * {@link addNodesToNodeFlowStack}. Candidate stacks are frames containing at least one relevant
 * center (free centers when the selection has any, otherwise the known centers); the frame with
 * the most centers wins, ties keep the smaller area then document order. `acceptedNodeIds` is
 * capacity-truncated exactly like the add helper, so `eligible` implies the release really merges
 * at least one node. Inputs are never mutated.
 */
export interface NodeFlowStackDropPlan {
  stackId: string;
  /** Known nodes that may be added (neither grouped nor stacked), in input order. */
  freeNodeIds: string[];
  /** Subset the drag-stop add helper will accept (capacity-truncated). */
  acceptedNodeIds: string[];
  capacity: number;
  /** True when every relevant center is inside the chosen frame. */
  allInside: boolean;
  eligible: boolean;
  reason: NodeFlowStackDropBlockReason | null;
}

export type NodeFlowStackDropBlockReason = "outside" | "stacked" | "grouped" | "full";

interface NodeFlowStackDropCache {
  frames: ReturnType<typeof getNodeFlowStackFrames>;
  knownIds: Set<string>;
  groupedIds: Set<string>;
  stackedIds: Set<string>;
}

// A drag can fire onNodeDrag for many frames; the document object is immutable between edits, so
// caching the derived frame/group/stack indexes keeps each move at O(stacks + points) instead of
// rebuilding node Maps per frame. New document objects naturally miss the cache.
const dropCache = new WeakMap<NodeFlowDocument, NodeFlowStackDropCache>();

function getDropCache(document: NodeFlowDocument): NodeFlowStackDropCache {
  const cached = dropCache.get(document);
  if (cached) return cached;
  const cache: NodeFlowStackDropCache = {
    frames: getNodeFlowStackFrames(document),
    knownIds: new Set(document.nodes.map((node) => node.id)),
    groupedIds: new Set((document.groups ?? []).flatMap((group) => group.nodeIds)),
    stackedIds: new Set((document.stacks ?? []).flatMap((stack) => stack.nodeIds)),
  };
  dropCache.set(document, cache);
  return cache;
}

export function resolveNodeFlowStackDropPlan(
  document: NodeFlowDocument,
  points: readonly NodeFlowStackDragPoint[] | null | undefined,
): NodeFlowStackDropPlan | null {
  if (!Array.isArray(points) || points.length === 0) return null;

  const { frames, knownIds, groupedIds, stackedIds } = getDropCache(document);
  const seen = new Set<string>();
  const known: { id: string; center: { x: number; y: number } }[] = [];
  const free: { id: string; center: { x: number; y: number } }[] = [];
  for (const point of points) {
    if (!point || typeof point.id !== "string") continue;
    const { id, center } = point;
    if (!knownIds.has(id) || seen.has(id) || !isCenter(center)) continue;
    seen.add(id);
    known.push({ id, center });
    if (!groupedIds.has(id) && !stackedIds.has(id)) free.push({ id, center });
  }
  if (known.length === 0) return null;

  const relevant = free.length > 0 ? free : known;
  let target: {
    frame: ReturnType<typeof getNodeFlowStackFrames>[number];
    inside: number;
    area: number;
  } | null = null;
  for (const frame of frames) {
    const inside = relevant.filter((point) => containsCenter(frame.bounds, point.center)).length;
    if (inside === 0) continue;
    const area = frame.bounds.width * frame.bounds.height;
    if (!target || inside > target.inside || (inside === target.inside && area < target.area)) {
      target = { frame, inside, area };
    }
  }
  if (!target) return null;

  const { frame } = target;
  const allInside = relevant.every((point) => containsCenter(frame.bounds, point.center));
  const capacity = Math.max(0, NODE_FLOW_STACK_MAX_MEMBERS - frame.stack.nodeIds.length);
  // Only an in-frame gesture would ever reach the add helper; a partial-outside gesture is a no-op.
  const acceptedNodeIds = allInside ? free.slice(0, capacity).map((point) => point.id) : [];
  const eligible = free.length > 0 && allInside && acceptedNodeIds.length > 0;

  let reason: NodeFlowStackDropBlockReason | null = null;
  if (!eligible) {
    if (free.length > 0) {
      reason = allInside ? "full" : "outside";
    } else {
      reason = known.some((point) => stackedIds.has(point.id)) ? "stacked" : "grouped";
    }
  }

  return {
    stackId: frame.stack.id,
    freeNodeIds: free.map((point) => point.id),
    acceptedNodeIds,
    capacity,
    allInside,
    eligible,
    reason,
  };
}

/**
 * Resolves which stack a drag gesture should add the dragged nodes to (matrix OR10).
 *
 * Uses {@link resolveNodeFlowStackDropPlan}: the gesture is accepted only when every free dragged
 * center lies inside the same stack frame, and the returned ids are capacity-truncated exactly like
 * the drag-stop add helper. Unknown, grouped or already-stacked points are ignored. Returns null
 * when nothing would be added.
 */
export function resolveNodeFlowStackDragIn(
  document: NodeFlowDocument,
  points: readonly NodeFlowStackDragPoint[] | null | undefined,
): NodeFlowStackDragTarget | null {
  const plan = resolveNodeFlowStackDropPlan(document, points);
  if (!plan?.eligible) return null;
  return { stackId: plan.stackId, nodeIds: plan.acceptedNodeIds };
}

export type { NodeFlowStackDropBlockReason as NodeFlowStackDropReason };

export interface NodeFlowStackDropFeedback {
  stackId: string;
  /** True when releasing here would add at least one dragged node to the stack. */
  eligible: boolean;
  /** Blocking reason when `eligible` is false, null for a valid drop. */
  reason: NodeFlowStackDropBlockReason | null;
  /** How many dragged nodes would actually be added (capacity-truncated; 0 when blocked). */
  acceptedCount: number;
}

/**
 * Live drag feedback for OR10: which stack the pointer is currently over and whether releasing
 * there would be accepted. Unlike {@link resolveNodeFlowStackDragIn} this also reports the first
 * blocking reason so the canvas can highlight an invalid target while the gesture is still active.
 * Eligibility and capacity come from the same plan as the drag-stop merge.
 */
export function resolveNodeFlowStackDropFeedback(
  document: NodeFlowDocument,
  points: readonly NodeFlowStackDragPoint[] | null | undefined,
): NodeFlowStackDropFeedback | null {
  const plan = resolveNodeFlowStackDropPlan(document, points);
  if (!plan) return null;
  return {
    stackId: plan.stackId,
    eligible: plan.eligible,
    reason: plan.reason,
    acceptedCount: plan.acceptedNodeIds.length,
  };
}

/**
 * Resolves which stack members a drag gesture pulled out of their stack (matrix OR10).
 *
 * Every document stack reports the already-placed member nodes whose point center moved outside the
 * stack frame expanded by `margin` (default 24; non-finite falls back to 24, negative clamps to 0).
 * A center exactly on the expanded boundary still counts as inside. Stack frames without existing
 * members are skipped. Results follow document order, and nodeIds follow the input point order.
 */
export function resolveNodeFlowStackDragOut(
  document: NodeFlowDocument,
  points: readonly NodeFlowStackDragPoint[] | null | undefined,
  options: NodeFlowStackDragOutOptions = {},
): NodeFlowStackDragTarget[] {
  if (!Array.isArray(points) || points.length === 0) return [];

  const margin = normalizeMargin(options.margin);
  const knownNodes = new Set(document.nodes.map((node) => node.id));
  const centers = new Map<string, { x: number; y: number }>();
  for (const point of points) {
    if (!point || typeof point.id !== "string") continue;
    const { id, center } = point;
    if (!knownNodes.has(id) || centers.has(id) || !isCenter(center)) continue;
    centers.set(id, center);
  }

  const targets: NodeFlowStackDragTarget[] = [];
  for (const frame of getNodeFlowStackFrames(document)) {
    const members = new Set(frame.stack.nodeIds);
    const draggedOut: string[] = [];
    for (const [nodeId, center] of centers) {
      if (!members.has(nodeId)) continue;
      if (!containsExpandedCenter(frame.bounds, center, margin)) draggedOut.push(nodeId);
    }
    if (draggedOut.length > 0) targets.push({ stackId: frame.stack.id, nodeIds: draggedOut });
  }
  return targets;
}

function isCenter(center: { x: number; y: number } | null | undefined): boolean {
  return Boolean(center && Number.isFinite(center.x) && Number.isFinite(center.y));
}

function containsCenter(bounds: NodeFlowStackBounds, center: { x: number; y: number }): boolean {
  return (
    center.x >= bounds.x &&
    center.x <= bounds.x + bounds.width &&
    center.y >= bounds.y &&
    center.y <= bounds.y + bounds.height
  );
}

function containsExpandedCenter(
  bounds: NodeFlowStackBounds,
  center: { x: number; y: number },
  margin: number,
): boolean {
  return (
    center.x >= bounds.x - margin &&
    center.x <= bounds.x + bounds.width + margin &&
    center.y >= bounds.y - margin &&
    center.y <= bounds.y + bounds.height + margin
  );
}

function normalizeMargin(margin: number | undefined): number {
  if (margin === undefined || !Number.isFinite(margin)) return DEFAULT_DRAG_OUT_MARGIN;
  return Math.max(0, margin);
}
