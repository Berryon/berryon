import { type NodeFlowDocument, type NodeFlowGroup, nodeFlowDocumentSchema } from "@repo/shared";
import { getNodeFlowNodeSize } from "./node-flow";
import { getNodeFlowGroupBounds, type NodeFlowGroupBounds } from "./node-flow-groups";

const MIN_SCALE = 0.25;
const MAX_SCALE = 4;
const MIN_NODE_DIMENSION = 32;
const MAX_NODE_DIMENSION = 10_000;
const EPSILON = 0.001;

export interface NodeFlowGroupResizeResult {
  document: NodeFlowDocument;
  changed: boolean;
}

function clampScale(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
}

function scaleGroupNodes(
  document: NodeFlowDocument,
  group: NodeFlowGroup,
  sx: number,
  sy: number,
): NodeFlowDocument["nodes"] | null {
  const bounds = getNodeFlowGroupBounds(document, group, { padding: 0 });
  if (!bounds) return null;
  const members = new Set(group.nodeIds);
  return document.nodes.map((node) => {
    if (!members.has(node.id)) return node;
    const x = Math.round((bounds.x + (node.position.x - bounds.x) * sx) * 10) / 10;
    const y = Math.round((bounds.y + (node.position.y - bounds.y) * sy) * 10) / 10;
    // Media nodes calibrate their size from the media aspect on load (applyNodeFlowImageLoad);
    // scaling their stored size would be normalized away on reload. Group resize therefore
    // reflows media nodes and only scales the stored size of media-less nodes (text/audio).
    if (node.media) return { ...node, position: { x, y } };
    const size = getNodeFlowNodeSize(node);
    const width = Math.min(
      MAX_NODE_DIMENSION,
      Math.max(MIN_NODE_DIMENSION, Math.round(size.width * sx)),
    );
    const height = Math.min(
      MAX_NODE_DIMENSION,
      Math.max(MIN_NODE_DIMENSION, Math.round(size.height * sy)),
    );
    return { ...node, position: { x, y }, size: { width, height } };
  });
}

/**
 * Preview bounds for an in-flight resize: same member transform as the commit, then the group's
 * normal padding is re-applied (instead of scaling the padded frame, which inflated the padding).
 */
export function previewNodeFlowGroupResizeBounds(
  document: NodeFlowDocument,
  groupId: string,
  scaleX: number,
  scaleY: number,
): NodeFlowGroupBounds | null {
  const group = (document.groups ?? []).find((item) => item.id === groupId);
  if (!group) return null;
  const sx = clampScale(scaleX);
  const sy = clampScale(scaleY);
  if (sx === null || sy === null) return null;
  if (Math.abs(sx - 1) < EPSILON && Math.abs(sy - 1) < EPSILON) {
    return getNodeFlowGroupBounds(document, group);
  }
  const nodes = scaleGroupNodes(document, group, sx, sy);
  if (!nodes) return null;
  return getNodeFlowGroupBounds({ ...document, nodes }, group);
}

/**
 * OR04 group resize: scales member positions and node sizes around the group content origin.
 * Returns a new document (one undo step) and never mutates the input; runs/nodes/edges keep their
 * array identity so the run-array identity boundary in the undo history is not crossed.
 */
export function resizeNodeFlowGroupMembers(
  document: NodeFlowDocument,
  groupId: string,
  scaleX: number,
  scaleY: number,
): NodeFlowGroupResizeResult | null {
  const group = (document.groups ?? []).find((item) => item.id === groupId);
  if (!group) return null;
  const sx = clampScale(scaleX);
  const sy = clampScale(scaleY);
  if (sx === null || sy === null) return null;
  if (Math.abs(sx - 1) < EPSILON && Math.abs(sy - 1) < EPSILON) {
    return { document, changed: false };
  }
  const nodes = scaleGroupNodes(document, group, sx, sy);
  if (!nodes) return null;
  const next = { ...document, nodes };
  const parsed = nodeFlowDocumentSchema.safeParse(next);
  if (!parsed.success) return null;
  const nextDocument = parsed.data;
  // The schema parse clones every array; keep the run list identity for the undo history boundary.
  nextDocument.runs = document.runs;
  nextDocument.edges = document.edges;
  return { document: nextDocument, changed: true };
}
