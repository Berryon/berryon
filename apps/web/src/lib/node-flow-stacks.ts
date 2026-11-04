import {
  NODE_FLOW_STACK_MAX_MEMBERS,
  NODE_FLOW_STACK_MIN_MEMBERS,
  type NodeFlowDocument,
  type NodeFlowStack,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { getNodeFlowNodeSize } from "./node-flow";

const MAX_STACKS = 50;
const DEFAULT_STACK_PADDING = 24;
const MAX_STACK_TITLE_LENGTH = 120;

export interface NodeFlowStackBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NodeFlowStackFrame {
  stack: NodeFlowStack;
  bounds: NodeFlowStackBounds;
}

/**
 * Document-level stacks (matrix OR08/OR11).
 *
 * Stacks are a flat and exclusive membership slice stored on the flow document
 * (`document.stacks`): a node belongs to at most one group or stack. Every mutation returns a new
 * document (inputs are never mutated), keeps the `nodes`/`edges`/`groups` references untouched and
 * re-attaches the original `runs` array after schema validation, because the editor treats a run
 * array identity change as a paid-run boundary.
 */
export function createNodeFlowStack(
  document: NodeFlowDocument,
  nodeIds: readonly string[],
  options: { id?: string; title?: string; collapsed?: boolean } = {},
): { document: NodeFlowDocument; stack: NodeFlowStack } | null {
  const stacks = document.stacks ?? [];
  if (stacks.length >= MAX_STACKS) return null;

  const knownNodes = new Set(document.nodes.map((node) => node.id));
  const usedNodes = new Set([
    ...(document.groups ?? []).flatMap((group) => group.nodeIds),
    ...stacks.flatMap((stack) => stack.nodeIds),
  ]);
  const members: string[] = [];
  const seen = new Set<string>();
  for (const nodeId of nodeIds) {
    if (!knownNodes.has(nodeId) || seen.has(nodeId) || usedNodes.has(nodeId)) continue;
    seen.add(nodeId);
    members.push(nodeId);
  }
  if (members.length < NODE_FLOW_STACK_MIN_MEMBERS) return null;
  if (members.length > NODE_FLOW_STACK_MAX_MEMBERS) return null;

  const title = options.title?.trim();
  const stack: NodeFlowStack = {
    id: options.id ?? crypto.randomUUID(),
    nodeIds: members,
    ...(title ? { title } : {}),
    ...(options.collapsed !== undefined ? { collapsed: options.collapsed } : {}),
  };
  const next = { ...document, stacks: [...stacks, stack] };
  const parsed = nodeFlowDocumentSchema.safeParse(next);
  if (!parsed.success) return null;
  return { document: withOriginalRuns(next, document), stack };
}

/** Removes one stack; unknown ids return null. The last removal drops the `stacks` key. */
export function removeNodeFlowStack(
  document: NodeFlowDocument,
  stackId: string,
): NodeFlowDocument | null {
  const stacks = document.stacks;
  if (!stacks) return null;
  if (!stacks.some((stack) => stack.id === stackId)) return null;
  const remaining = stacks.filter((stack) => stack.id !== stackId);
  const next: NodeFlowDocument = { ...document };
  if (remaining.length > 0) next.stacks = remaining;
  else delete next.stacks;
  return next;
}

/**
 * Updates title/collapsed. `title: null` or a blank title clears the title. Unchanged patches
 * return the same document so the editor commit records no undo step.
 */
export function updateNodeFlowStack(
  document: NodeFlowDocument,
  stackId: string,
  patch: { title?: string | null; collapsed?: boolean },
): NodeFlowDocument | null {
  const stacks = document.stacks;
  if (!stacks) return null;
  const index = stacks.findIndex((stack) => stack.id === stackId);
  if (index === -1) return null;
  const current = stacks[index] as NodeFlowStack;

  let nextTitle: string | undefined = current.title;
  if (patch.title !== undefined) {
    nextTitle = patch.title === null ? undefined : patch.title.trim() || undefined;
  }
  if (nextTitle !== undefined && nextTitle.length > MAX_STACK_TITLE_LENGTH) return null;
  const nextCollapsed = patch.collapsed === undefined ? current.collapsed : patch.collapsed;
  if (nextTitle === current.title && nextCollapsed === current.collapsed) return document;

  const updated: NodeFlowStack = { ...current, nodeIds: [...current.nodeIds] };
  if (nextTitle !== undefined) updated.title = nextTitle;
  else delete updated.title;
  if (nextCollapsed !== undefined) updated.collapsed = nextCollapsed;
  else delete updated.collapsed;
  const nextStacks = [...stacks];
  nextStacks[index] = updated;
  const next = { ...document, stacks: nextStacks };
  const parsed = nodeFlowDocumentSchema.safeParse(next);
  if (!parsed.success) return null;
  return withOriginalRuns(next, document);
}

/** Adds existing, ungrouped/unstacked nodes; capacity is capped at the frozen max members. */
export function addNodesToNodeFlowStack(
  document: NodeFlowDocument,
  stackId: string,
  nodeIds: readonly string[],
): { document: NodeFlowDocument; added: string[] } | null {
  const stacks = document.stacks;
  if (!stacks) return null;
  const index = stacks.findIndex((stack) => stack.id === stackId);
  if (index === -1) return null;
  const target = stacks[index] as NodeFlowStack;
  const usedNodes = new Set([
    ...(document.groups ?? []).flatMap((group) => group.nodeIds),
    ...stacks.flatMap((stack) => stack.nodeIds),
  ]);
  const knownNodes = new Set(document.nodes.map((node) => node.id));
  const capacity = NODE_FLOW_STACK_MAX_MEMBERS - target.nodeIds.length;
  if (capacity <= 0) return null;

  const added: string[] = [];
  const seen = new Set<string>();
  for (const nodeId of nodeIds) {
    if (added.length >= capacity) break;
    if (!knownNodes.has(nodeId) || usedNodes.has(nodeId) || seen.has(nodeId)) continue;
    seen.add(nodeId);
    added.push(nodeId);
  }
  if (added.length === 0) return null;

  const nextStacks = [...stacks];
  nextStacks[index] = { ...target, nodeIds: [...target.nodeIds, ...added] };
  const next = { ...document, stacks: nextStacks };
  const parsed = nodeFlowDocumentSchema.safeParse(next);
  if (!parsed.success) return null;
  return { document: withOriginalRuns(next, document), added };
}

/** Removes members; a stack that would drop below the minimum is dissolved entirely. */
export function removeNodesFromNodeFlowStack(
  document: NodeFlowDocument,
  stackId: string,
  nodeIds: readonly string[],
): { document: NodeFlowDocument; removed: string[] } | null {
  const stacks = document.stacks;
  if (!stacks) return null;
  const index = stacks.findIndex((stack) => stack.id === stackId);
  if (index === -1) return null;
  const target = stacks[index] as NodeFlowStack;
  const members = new Set(target.nodeIds);

  const removed: string[] = [];
  const requested = new Set<string>();
  for (const nodeId of nodeIds) {
    if (!members.has(nodeId) || requested.has(nodeId)) continue;
    requested.add(nodeId);
    removed.push(nodeId);
  }
  if (removed.length === 0) return null;

  const remaining = target.nodeIds.filter((nodeId) => !requested.has(nodeId));
  const nextStacks =
    remaining.length >= NODE_FLOW_STACK_MIN_MEMBERS
      ? stacks.map((stack, stackIndex) =>
          stackIndex === index ? { ...target, nodeIds: remaining } : stack,
        )
      : stacks.filter((_stack, stackIndex) => stackIndex !== index);
  const next: NodeFlowDocument = { ...document, stacks: nextStacks };
  if (nextStacks.length === 0) delete next.stacks;
  const parsed = nodeFlowDocumentSchema.safeParse(next);
  if (!parsed.success) return null;
  return { document: withOriginalRuns(next, document), removed };
}

/**
 * Repairs stack membership: drops unknown/duplicate members (first occurrence wins), members already
 * claimed by a group or an earlier stack, and stacks that end with fewer than two members. Documents
 * without stacks (or already valid stacks) are returned by reference.
 */
export function pruneNodeFlowStacks(document: NodeFlowDocument): NodeFlowDocument {
  if (!document.stacks) return document;
  const knownNodes = new Set(document.nodes.map((node) => node.id));
  const usedStackIds = new Set<string>();
  const claimedNodes = new Set((document.groups ?? []).flatMap((group) => group.nodeIds));
  let changed = false;
  const pruned: NodeFlowStack[] = [];
  for (const stack of document.stacks) {
    if (usedStackIds.has(stack.id)) {
      changed = true;
      continue;
    }
    const members: string[] = [];
    const seen = new Set<string>();
    for (const nodeId of stack.nodeIds) {
      if (!knownNodes.has(nodeId) || seen.has(nodeId) || claimedNodes.has(nodeId)) {
        changed = true;
        continue;
      }
      seen.add(nodeId);
      members.push(nodeId);
    }
    if (members.length < NODE_FLOW_STACK_MIN_MEMBERS) {
      changed = true;
      continue;
    }
    usedStackIds.add(stack.id);
    for (const nodeId of members) claimedNodes.add(nodeId);
    if (members.length === stack.nodeIds.length) {
      pruned.push(stack);
    } else {
      changed = true;
      pruned.push({ ...stack, nodeIds: members });
    }
  }
  if (!changed) return document;
  const next: NodeFlowDocument = { ...document };
  if (pruned.length > 0) next.stacks = pruned;
  else delete next.stacks;
  return next;
}

/** Returns the id of the stack containing `nodeId`, or null when the node is not stacked. */
export function getNodeFlowStackForNode(document: NodeFlowDocument, nodeId: string): string | null {
  if (!nodeId) return null;
  for (const stack of document.stacks ?? []) {
    if (stack.nodeIds.includes(nodeId)) return stack.id;
  }
  return null;
}

/** Axis-aligned frame of the stack's existing member nodes, padded by 24px by default. */
export function getNodeFlowStackBounds(
  document: NodeFlowDocument,
  stack: NodeFlowStack,
  options: { padding?: number } = {},
): NodeFlowStackBounds | null {
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let members = 0;
  for (const nodeId of stack.nodeIds) {
    const node = nodesById.get(nodeId);
    if (!node) continue;
    const size = getNodeFlowNodeSize(node);
    minX = Math.min(minX, node.position.x);
    minY = Math.min(minY, node.position.y);
    maxX = Math.max(maxX, node.position.x + size.width);
    maxY = Math.max(maxY, node.position.y + size.height);
    members += 1;
  }
  if (members === 0) return null;
  const rawPadding = options.padding ?? DEFAULT_STACK_PADDING;
  const padding = Number.isFinite(rawPadding) ? Math.max(0, rawPadding) : DEFAULT_STACK_PADDING;
  if (![minX, minY, maxX, maxY].every(Number.isFinite)) return null;
  return {
    x: minX - padding,
    y: minY - padding,
    width: maxX - minX + padding * 2,
    height: maxY - minY + padding * 2,
  };
}

/**
 * Member ids hidden by collapsed stacks (matrix OR08/OR09 display state). The page derives the
 * React Flow node/edge `hidden` props from this set so a re-render can never reset the collapsed
 * visibility, and the stack overlay uses it for the display-only proxy edges.
 */
export function getNodeFlowCollapsedMemberIds(document: NodeFlowDocument): Set<string> {
  const ids = new Set<string>();
  for (const stack of document.stacks ?? []) {
    if (stack.collapsed === false) continue;
    for (const nodeId of stack.nodeIds) ids.add(nodeId);
  }
  return ids;
}

/** Bounds for every stack with at least one existing member, in document order. */
export function getNodeFlowStackFrames(document: NodeFlowDocument): NodeFlowStackFrame[] {
  const frames: NodeFlowStackFrame[] = [];
  for (const stack of document.stacks ?? []) {
    const bounds = getNodeFlowStackBounds(document, stack);
    if (bounds) frames.push({ stack, bounds });
  }
  return frames;
}

function withOriginalRuns(next: NodeFlowDocument, document: NodeFlowDocument): NodeFlowDocument {
  // `safeParse` clones arrays; the editor treats a run identity change as a paid-run boundary.
  return { ...next, runs: document.runs };
}
