import {
  NODE_FLOW_GROUP_COLORS,
  type NodeFlowDocument,
  type NodeFlowGroup,
  type NodeFlowGroupColor,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { getNodeFlowNodeSize } from "./node-flow";

const MAX_GROUPS = 50;
const MAX_GROUP_MEMBERS = 50;
const MIN_GROUP_MEMBERS = 2;
const DEFAULT_GROUP_PADDING = 24;
const POSITION_LIMIT = 1_000_000;

export interface NodeFlowGroupBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NodeFlowGroupFrame {
  group: NodeFlowGroup;
  bounds: NodeFlowGroupBounds;
}

/**
 * Document-level node groups (matrix OR03/OR05).
 *
 * Groups are a flat, exclusive membership slice stored on the flow document (`document.groups`).
 * Every mutation returns a new document (inputs are never mutated), validates/creates only schema
 * legal group shapes and leaves nodes/edges/runs untouched. Titles default to English data strings
 * (`Group <n>`) because the UI supplies localized titles.
 */
export function createNodeFlowGroup(
  document: NodeFlowDocument,
  nodeIds: readonly string[],
  options: { id?: string; title?: string; color?: NodeFlowGroupColor } = {},
): { document: NodeFlowDocument; group: NodeFlowGroup } | null {
  const groups = document.groups ?? [];
  if (groups.length >= MAX_GROUPS) return null;

  const knownNodes = new Set(document.nodes.map((node) => node.id));
  const groupedNodes = new Set(groups.flatMap((group) => group.nodeIds));
  const members: string[] = [];
  const seen = new Set<string>();
  for (const nodeId of nodeIds) {
    if (!knownNodes.has(nodeId) || seen.has(nodeId) || groupedNodes.has(nodeId)) continue;
    seen.add(nodeId);
    members.push(nodeId);
  }
  if (members.length < MIN_GROUP_MEMBERS || members.length > MAX_GROUP_MEMBERS) return null;

  const group: NodeFlowGroup = {
    id: options.id ?? crypto.randomUUID(),
    title: options.title ?? `Group ${groups.length + 1}`,
    nodeIds: members,
    color: options.color ?? nextGroupColor(groups),
  };
  const next = { ...document, groups: [...groups, group] };
  const parsed = nodeFlowDocumentSchema.safeParse(next);
  if (!parsed.success) return null;
  const parsedGroups = parsed.data.groups ?? [];
  const nextDocument = parsed.data;
  // The schema parse clones every array; keep the run list identity so the undo history,
  // which treats a run-array identity change as a paid-run boundary, does not drop this step.
  nextDocument.runs = document.runs;
  return {
    document: nextDocument,
    group: parsedGroups[parsedGroups.length - 1] as NodeFlowGroup,
  };
}

/**
 * Returns the selected node ids that a new group could actually adopt: known nodes, deduped,
 * not already members of any group. The context menu uses this to keep "Group" disabled when
 * every selected node is already grouped, and to report the real member count on mixed selections.
 */
export function groupableNodeFlowNodeIds(
  document: NodeFlowDocument,
  nodeIds: readonly string[],
): string[] {
  const knownNodes = new Set(document.nodes.map((node) => node.id));
  const groupedNodes = new Set((document.groups ?? []).flatMap((group) => group.nodeIds));
  const seen = new Set<string>();
  const members: string[] = [];
  for (const nodeId of nodeIds) {
    if (!knownNodes.has(nodeId) || seen.has(nodeId) || groupedNodes.has(nodeId)) continue;
    seen.add(nodeId);
    members.push(nodeId);
  }
  return members;
}

/** True when a new group with at least two currently ungrouped selected nodes can be created. */
export function canGroupNodeFlowSelection(
  document: NodeFlowDocument,
  nodeIds: readonly string[],
): boolean {
  if ((document.groups ?? []).length >= MAX_GROUPS) return false;
  return groupableNodeFlowNodeIds(document, nodeIds).length >= MIN_GROUP_MEMBERS;
}

/** Removes the group with `groupId`; unknown ids return null. */
export function removeNodeFlowGroup(
  document: NodeFlowDocument,
  groupId: string,
): NodeFlowDocument | null {
  const groups = document.groups;
  if (!groups) return null;
  if (!groups.some((group) => group.id === groupId)) return null;
  const remaining = groups.filter((group) => group.id !== groupId);
  const next: NodeFlowDocument = { ...document };
  if (remaining.length > 0) next.groups = remaining;
  else delete next.groups;
  return next;
}

/** Renames/recolors a group. Blank or over-long titles and unknown ids return null. */
export function updateNodeFlowGroup(
  document: NodeFlowDocument,
  groupId: string,
  patch: { title?: string; color?: NodeFlowGroupColor },
): NodeFlowDocument | null {
  const groups = document.groups;
  if (!groups) return null;
  const index = groups.findIndex((group) => group.id === groupId);
  if (index === -1) return null;
  const current = groups[index] as NodeFlowGroup;
  const title = patch.title === undefined ? current.title : patch.title.trim();
  if (title.length === 0 || title.length > 120) return null;
  if (patch.color !== undefined && !NODE_FLOW_GROUP_COLORS.includes(patch.color)) return null;
  const color = patch.color ?? current.color;
  // A no-op edit must keep the document reference so the editor commit records no undo step.
  if (title === current.title && color === current.color) return document;
  const updated: NodeFlowGroup = { ...current, title, color };
  const nextGroups = [...groups];
  nextGroups[index] = updated;
  return { ...document, groups: nextGroups };
}

/** Translates only the group's member nodes; non-finite deltas return null. */
export function moveNodeFlowGroupMembers(
  document: NodeFlowDocument,
  groupId: string,
  dx: number,
  dy: number,
): NodeFlowDocument | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  const group = document.groups?.find((item) => item.id === groupId);
  if (!group) return null;
  const memberIds = new Set(group.nodeIds);
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      memberIds.has(node.id)
        ? {
            ...node,
            position: {
              x: clampPosition(node.position.x + dx),
              y: clampPosition(node.position.y + dy),
            },
          }
        : node,
    ),
  };
}

/**
 * Repairs group membership: drops unknown/duplicate node ids (first occurrence wins), removes
 * groups with fewer than two remaining members and groups whose id/members were already claimed by
 * an earlier group. Documents without groups are returned by reference.
 */
export function pruneNodeFlowGroups(document: NodeFlowDocument): NodeFlowDocument {
  if (!document.groups) return document;
  const knownNodes = new Set(document.nodes.map((node) => node.id));
  const usedGroupIds = new Set<string>();
  const claimedNodes = new Set<string>();
  let changed = false;
  const pruned: NodeFlowGroup[] = [];
  for (const group of document.groups) {
    if (usedGroupIds.has(group.id)) {
      changed = true;
      continue;
    }
    const members: string[] = [];
    const seen = new Set<string>();
    for (const nodeId of group.nodeIds) {
      if (!knownNodes.has(nodeId) || seen.has(nodeId) || claimedNodes.has(nodeId)) {
        changed = true;
        continue;
      }
      seen.add(nodeId);
      members.push(nodeId);
    }
    if (members.length < MIN_GROUP_MEMBERS) {
      changed = true;
      continue;
    }
    usedGroupIds.add(group.id);
    for (const nodeId of members) claimedNodes.add(nodeId);
    if (members.length === group.nodeIds.length) {
      pruned.push(group);
    } else {
      changed = true;
      pruned.push({ ...group, nodeIds: members });
    }
  }
  if (!changed) return document;
  const next: NodeFlowDocument = { ...document };
  if (pruned.length > 0) next.groups = pruned;
  else delete next.groups;
  return next;
}

/** Axis-aligned frame of the group's existing member nodes, padded by 24px by default. */
export function getNodeFlowGroupBounds(
  document: NodeFlowDocument,
  group: NodeFlowGroup,
  options: { padding?: number } = {},
): NodeFlowGroupBounds | null {
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let members = 0;
  for (const nodeId of group.nodeIds) {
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
  const rawPadding = options.padding ?? DEFAULT_GROUP_PADDING;
  const padding = Number.isFinite(rawPadding) ? Math.max(0, rawPadding) : DEFAULT_GROUP_PADDING;
  if (![minX, minY, maxX, maxY].every(Number.isFinite)) return null;
  return {
    x: minX - padding,
    y: minY - padding,
    width: maxX - minX + padding * 2,
    height: maxY - minY + padding * 2,
  };
}

/** Bounds for every group with at least one existing member, in document order. */
export function getNodeFlowGroupFrames(document: NodeFlowDocument): NodeFlowGroupFrame[] {
  const frames: NodeFlowGroupFrame[] = [];
  for (const group of document.groups ?? []) {
    const bounds = getNodeFlowGroupBounds(document, group);
    if (bounds) frames.push({ group, bounds });
  }
  return frames;
}

/** Returns the id of the group containing `nodeId`, or null when the node is ungrouped. */
export function getNodeFlowGroupForNode(document: NodeFlowDocument, nodeId: string): string | null {
  if (!nodeId) return null;
  for (const group of document.groups ?? []) {
    if (group.nodeIds.includes(nodeId)) return group.id;
  }
  return null;
}

function nextGroupColor(groups: readonly NodeFlowGroup[]): NodeFlowGroupColor {
  const used = new Set(groups.map((group) => group.color));
  const unused = NODE_FLOW_GROUP_COLORS.find((color) => !used.has(color));
  if (unused) return unused;
  return NODE_FLOW_GROUP_COLORS[
    groups.length % NODE_FLOW_GROUP_COLORS.length
  ] as NodeFlowGroupColor;
}

function clampPosition(value: number): number {
  return Math.max(-POSITION_LIMIT, Math.min(POSITION_LIMIT, value));
}
