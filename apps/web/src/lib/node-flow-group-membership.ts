import { type NodeFlowDocument, type NodeFlowGroup, nodeFlowDocumentSchema } from "@repo/shared";

const MAX_GROUP_MEMBERS = 50;
const MIN_GROUP_MEMBERS = 2;

/**
 * Explicit group membership edits (matrix OR04).
 *
 * Groups are a flat document slice with exclusive membership, so adding nodes only accepts existing
 * nodes that belong to no group yet, and removing enough nodes dissolves the remaining group instead
 * of leaving an invalid (<2 members) document. Both helpers return a new document while keeping the
 * `nodes`/`edges`/`runs` references untouched, and validate the result before returning it.
 */
export function addNodesToNodeFlowGroup(
  document: NodeFlowDocument,
  groupId: string,
  nodeIds: readonly string[],
): { document: NodeFlowDocument; added: string[] } | null {
  const groups = document.groups;
  if (!groups) return null;
  const index = groups.findIndex((group) => group.id === groupId);
  if (index === -1) return null;
  const target = groups[index] as NodeFlowGroup;
  const usedIds = new Set(groups.flatMap((group) => group.nodeIds));
  const knownNodes = new Set(document.nodes.map((node) => node.id));
  const capacity = MAX_GROUP_MEMBERS - target.nodeIds.length;
  if (capacity <= 0) return null;

  const added: string[] = [];
  const seen = new Set<string>();
  for (const nodeId of nodeIds) {
    if (added.length >= capacity) break;
    if (!knownNodes.has(nodeId) || usedIds.has(nodeId) || seen.has(nodeId)) continue;
    seen.add(nodeId);
    added.push(nodeId);
  }
  if (added.length === 0) return null;

  const nextGroups = [...groups];
  nextGroups[index] = { ...target, nodeIds: [...target.nodeIds, ...added] };
  const next: NodeFlowDocument = { ...document, groups: nextGroups };
  return nodeFlowDocumentSchema.safeParse(next).success ? { document: next, added } : null;
}

export function removeNodesFromNodeFlowGroup(
  document: NodeFlowDocument,
  groupId: string,
  nodeIds: readonly string[],
): { document: NodeFlowDocument; removed: string[] } | null {
  const groups = document.groups;
  if (!groups) return null;
  const index = groups.findIndex((group) => group.id === groupId);
  if (index === -1) return null;
  const target = groups[index] as NodeFlowGroup;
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
  const nextGroups =
    remaining.length >= MIN_GROUP_MEMBERS
      ? groups.map((group, groupIndex) =>
          groupIndex === index ? { ...target, nodeIds: remaining } : group,
        )
      : groups.filter((_group, groupIndex) => groupIndex !== index);
  const next: NodeFlowDocument = { ...document, groups: nextGroups };
  if (nextGroups.length === 0) delete next.groups;
  return nodeFlowDocumentSchema.safeParse(next).success ? { document: next, removed } : null;
}
