import type { NodeFlowDocument } from "@repo/shared";
import { pruneNodeFlowGroups } from "./node-flow-groups";
import { getNodeFlowReferences, removeMissingNodeFlowMentions } from "./node-flow-references";
import { relinkShotTable } from "./node-flow-shot-links";
import { snapshotShotTables } from "./node-flow-shot-view";
import { pruneNodeFlowStacks } from "./node-flow-stacks";
import { withoutNodeFlowTimelineShots } from "./node-flow-timeline";

export function copyNodeFlowSelection(
  document: NodeFlowDocument,
  source: NodeFlowDocument,
  selectedIds: string[],
  placement: number | { x: number; y: number } = 48,
  externalEdges: NodeFlowDocument["edges"] = [],
) {
  const selected = new Set(selectedIds);
  const selectedNodes = snapshotShotTables(source).nodes.filter((node) => selected.has(node.id));
  if (!selectedNodes.length) return { document, nodeIds: [] };
  const existing = new Set(document.nodes.map((node) => node.id));
  if (externalEdges.some((edge) => !existing.has(edge.source)))
    throw new Error("clipboardMissingReferences");
  const offset =
    typeof placement === "number"
      ? { x: placement, y: placement }
      : {
          x: placement.x - Math.min(...selectedNodes.map((node) => node.position.x)),
          y: placement.y - Math.min(...selectedNodes.map((node) => node.position.y)),
        };
  const ids = new Map(selectedNodes.map((node) => [node.id, crypto.randomUUID()]));
  const nodes = selectedNodes.map((node) => {
    const {
      resultHistory: _resultHistory,
      resultPreview: _resultPreview,
      ...singleMediaNode
    } = node;
    const draft = structuredClone(node.draft);
    if (draft.promptParts)
      draft.promptParts = draft.promptParts.map((part) =>
        part.type === "reference" ? { ...part, nodeId: ids.get(part.nodeId) ?? part.nodeId } : part,
      );
    const playlist = node.playlist
      ? {
          ...structuredClone(node.playlist),
          clips: node.playlist.clips.map((clip) => ({
            ...clip,
            nodeId: ids.get(clip.nodeId) ?? clip.nodeId,
          })),
        }
      : undefined;
    return {
      ...relinkShotTable(singleMediaNode, ids),
      draft,
      ...(playlist !== undefined ? { playlist } : {}),
      id: ids.get(node.id)!,
      position: { x: node.position.x + offset.x, y: node.position.y + offset.y },
    };
  });
  const edges = [...source.edges, ...externalEdges]
    .filter(
      (edge) =>
        (ids.has(edge.source) || ids.has(edge.target)) &&
        (ids.has(edge.source) || existing.has(edge.source)) &&
        (ids.has(edge.target) || existing.has(edge.target)),
    )
    .map((edge) => ({
      ...edge,
      id: crypto.randomUUID(),
      source: ids.get(edge.source) ?? edge.source,
      target: ids.get(edge.target) ?? edge.target,
    }));
  const outgoingTargets = new Set(
    edges.filter((edge) => existing.has(edge.target)).map((edge) => edge.target),
  );
  const orders = new Map<string, number>();
  const nextOrders = new Map<string, number>();
  for (const target of outgoingTargets) {
    const references = getNodeFlowReferences(document, target);
    for (const [order, reference] of references.entries()) orders.set(reference.edgeId, order);
    nextOrders.set(target, references.length);
  }
  const copiedEdges = edges.map((edge) => {
    const order = nextOrders.get(edge.target);
    if (order === undefined) return edge;
    nextOrders.set(edge.target, order + 1);
    return { ...edge, order };
  });
  return {
    document: {
      ...document,
      nodes: [...document.nodes, ...nodes],
      edges: [
        ...document.edges.map((edge) =>
          orders.has(edge.id) ? { ...edge, order: orders.get(edge.id)! } : edge,
        ),
        ...copiedEdges,
      ],
    },
    nodeIds: nodes.map((node) => node.id),
  };
}

export function resizeNodeFlowNodes(
  document: NodeFlowDocument,
  resized: Array<{
    id: string;
    size: NonNullable<NodeFlowDocument["nodes"][number]["size"]>;
    position?: NodeFlowDocument["nodes"][number]["position"];
  }>,
) {
  let changed = false;
  const nodes = document.nodes.map((node) => {
    const update = resized.find((item) => item.id === node.id);
    if (!update) return node;
    const position = update.position ?? node.position;
    if (
      node.size?.width === update.size.width &&
      node.size?.height === update.size.height &&
      node.position.x === position.x &&
      node.position.y === position.y &&
      node.userResized === true
    )
      return node;
    changed = true;
    return { ...node, size: update.size, position, userResized: true };
  });
  return changed ? { ...document, nodes } : document;
}

export function removeNodeFlowSelection(
  document: NodeFlowDocument,
  nodeIds: string[],
  edgeIds: string[],
) {
  const removedNodes = new Set(nodeIds);
  const removedEdges = new Set(edgeIds);
  const next = removeMissingNodeFlowMentions(
    {
      ...document,
      nodes: document.nodes.filter((node) => !removedNodes.has(node.id)),
      edges: document.edges.filter(
        (edge) =>
          !removedEdges.has(edge.id) &&
          !removedNodes.has(edge.source) &&
          !removedNodes.has(edge.target),
      ),
    },
    document,
  );
  // D3: deleting a timeline video node must not leave dangling timeline shots behind, otherwise the
  // shared document schema rejects the result and autosave fails.
  return withoutNodeFlowTimelineShots(next, removedNodes);
}

/**
 * Deletes the selection and repairs every membership slice in the same document: groups and stacks
 * shrink or disappear with their removed members. Pruning only groups left a stack pointing at a
 * deleted node, which the document schema rejects (the next autosave would fail).
 */
export function removeNodeFlowSelectionPruned(
  document: NodeFlowDocument,
  nodeIds: string[],
  edgeIds: string[],
): NodeFlowDocument {
  return pruneNodeFlowStacks(
    pruneNodeFlowGroups(removeNodeFlowSelection(snapshotShotTables(document), nodeIds, edgeIds)),
  );
}

export function moveNodeFlowNodes(
  document: NodeFlowDocument,
  moved: Array<Pick<NodeFlowDocument["nodes"][number], "id" | "position">>,
) {
  let changed = false;
  const nodes = document.nodes.map((node) => {
    const position = moved.find((item) => item.id === node.id)?.position;
    if (!position || (position.x === node.position.x && position.y === node.position.y))
      return node;
    changed = true;
    return { ...node, position };
  });
  return changed ? { ...document, nodes } : document;
}
