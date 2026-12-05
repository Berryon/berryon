import type { NodeFlowDocument, NodeFlowNode, NodeFlowVideoDraft } from "@repo/shared";
import { buildNodeFlowTimeline } from "./node-flow-timeline";

/**
 * P1 #5 consistency tooling (pure): the timeline-ordered consistency report plus the two canvas
 * mutations that make adjacent shots share visual continuity.
 *
 * - First-frame chain: capture a shot's tail frame (export engine/UI), insert it as an image node,
 *   then `applyNodeFlowFirstFrameLink` connects that image into the next video shot and switches the
 *   next shot's mode to "first-frame".
 * - Reference inputs: `applyNodeFlowReferenceInputs` wires a subject/reference set into one video
 *   shot and switches its mode to "reference".
 *
 * Everything here is DOM/network-free and immutable. Mutations return the input document by
 * reference when they cannot apply or would change nothing, and every changed output keeps the
 * shared document schema valid (unique edge ids, existing endpoints, legal video modes).
 */

export type NodeFlowConsistencyMode = NonNullable<NodeFlowVideoDraft["mode"]>;

export interface NodeFlowConsistencyShot {
  nodeId: string;
  /** 1-based shot number in the effective (explicit timeline) order. */
  index: number;
  title: string;
  hasPrompt: boolean;
  mode: NodeFlowConsistencyMode | null;
  /** Every result still retained in the node's result history (all takes). */
  takeCount: number;
  /** Incoming edges from image nodes that carry media (usable references). */
  referenceInputs: number;
  /** Time (seconds) to grab the tail frame: last 0.1s of the trimmed shot. */
  tailTime: number;
}

export interface NodeFlowConsistencyPair {
  fromNodeId: string;
  toNodeId: string;
  tailTime: number;
  sourceMediaUrl: string | null;
  nextMode: string | null;
}

export interface NodeFlowConsistencyReport {
  shots: NodeFlowConsistencyShot[];
  pairs: NodeFlowConsistencyPair[];
  missingPrompt: string[];
  shotsWithReferences: number;
  pairsWithSource: number;
  totalShots: number;
}

export interface NodeFlowFirstFrameLinkOptions {
  fromNodeId: string;
  toNodeId: string;
  imageNodeId: string;
  edgeId: string;
}

export interface NodeFlowReferenceInputsOptions {
  targetNodeId: string;
  imageNodeIds: readonly string[];
  edgeIds: readonly string[];
}

const TAIL_FRAME_OFFSET_SECONDS = 0.1;

function videoMode(node: NodeFlowNode | undefined): NodeFlowConsistencyMode | null {
  return node?.draft.video?.mode ?? null;
}

/** Incoming image edges → target node id counts (only image sources with media are references). */
function referenceInputCounts(
  document: NodeFlowDocument,
  nodesById: ReadonlyMap<string, NodeFlowNode>,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const edge of document.edges) {
    const source = nodesById.get(edge.source);
    if (!source) continue;
    if (source.type !== "image" || !source.media) continue;
    counts.set(edge.target, (counts.get(edge.target) ?? 0) + 1);
  }
  return counts;
}

function tailTimeForShot(trimEnd: number | undefined): number {
  if (trimEnd === undefined || !Number.isFinite(trimEnd)) return 0;
  return Math.max(0, trimEnd - TAIL_FRAME_OFFSET_SECONDS);
}

function takeCountOf(node: NodeFlowNode): number {
  return (node.resultHistory ?? []).reduce((total, batch) => total + batch.mediaIds.length, 0);
}

/**
 * Consistency report in explicit timeline order. Diagnostic only: it never mutates and does not
 * require the input document to pass the schema (in-progress canvas states are fine).
 */
export function getNodeFlowConsistencyReport(
  document: NodeFlowDocument,
): NodeFlowConsistencyReport {
  const plan = buildNodeFlowTimeline(document);
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const references = referenceInputCounts(document, nodesById);

  const shots: NodeFlowConsistencyShot[] = [];
  const missingPrompt: string[] = [];
  plan.shots.forEach((shot, index) => {
    const node = nodesById.get(shot.nodeId);
    if (!node) return;
    const hasPrompt = node.draft.prompt.trim().length > 0;
    if (!hasPrompt) missingPrompt.push(node.id);
    shots.push({
      nodeId: node.id,
      index: index + 1,
      title: node.title.trim(),
      hasPrompt,
      mode: videoMode(node),
      takeCount: takeCountOf(node),
      referenceInputs: references.get(node.id) ?? 0,
      tailTime: tailTimeForShot(shot.trimEnd),
    });
  });

  const pairs: NodeFlowConsistencyPair[] = [];
  for (let index = 0; index + 1 < shots.length; index += 1) {
    const from = shots[index];
    const to = shots[index + 1];
    if (!from || !to) continue;
    const fromNode = nodesById.get(from.nodeId);
    pairs.push({
      fromNodeId: from.nodeId,
      toNodeId: to.nodeId,
      tailTime: from.tailTime,
      sourceMediaUrl: fromNode?.media?.url ?? null,
      nextMode: to.mode,
    });
  }

  return {
    shots,
    pairs,
    missingPrompt,
    shotsWithReferences: shots.filter((shot) => shot.referenceInputs > 0).length,
    pairsWithSource: pairs.filter((pair) => pair.sourceMediaUrl !== null).length,
    totalShots: shots.length,
  };
}

type NodeFlowEdge = NodeFlowDocument["edges"][number];

/** Copy a node with its video draft mode switched (typed so the enum literal survives spreads). */
function withVideoMode(
  node: NodeFlowNode,
  videoDraft: NodeFlowVideoDraft,
  mode: NodeFlowConsistencyMode,
): NodeFlowNode {
  return { ...node, draft: { ...node.draft, video: { ...videoDraft, mode } } };
}

function edgeExists(document: NodeFlowDocument, source: string, target: string): boolean {
  return document.edges.some((edge) => edge.source === source && edge.target === target);
}

/**
 * Connect a captured tail-frame image to the next video shot and switch that shot to first-frame.
 *
 * No-ops (same reference) when: either video node is missing, the target is not a video node with a
 * video draft, the image node is missing/has no media/is not an image, or the edge id collides with
 * an unrelated edge (which would break the document schema).
 */
export function applyNodeFlowFirstFrameLink(
  document: NodeFlowDocument,
  options: NodeFlowFirstFrameLinkOptions,
): NodeFlowDocument {
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const fromNode = nodesById.get(options.fromNodeId);
  const toNode = nodesById.get(options.toNodeId);
  if (!fromNode || !toNode) return document;
  if (toNode.type !== "video") return document;
  const videoDraft = toNode.draft.video;
  if (!videoDraft) return document;
  const imageNode = nodesById.get(options.imageNodeId);
  if (!imageNode) return document;
  if (imageNode.type !== "image" || !imageNode.media) return document;

  const pairExists = edgeExists(document, options.imageNodeId, options.toNodeId);
  const idCollision = document.edges.some(
    (edge) =>
      edge.id === options.edgeId &&
      !(edge.source === options.imageNodeId && edge.target === options.toNodeId),
  );
  if (!pairExists && idCollision) return document;
  if (pairExists && videoDraft.mode === "first-frame") return document;

  const nodes = document.nodes.map((node) =>
    node.id === toNode.id ? withVideoMode(node, videoDraft, "first-frame") : node,
  );
  const edges: NodeFlowEdge[] = pairExists
    ? [...document.edges]
    : [
        ...document.edges,
        { id: options.edgeId, source: options.imageNodeId, target: options.toNodeId },
      ];
  return { ...document, nodes, edges };
}

/**
 * Wire uploaded reference images into one video shot and switch that shot to "reference" mode.
 *
 * Images are matched to `edgeIds` by index; missing/non-image/media-less nodes and existing
 * source→target pairs are skipped. A no-op (same reference) is returned when the target is invalid,
 * no usable image remains, or every edge already exists and the mode is already "reference".
 */
export function applyNodeFlowReferenceInputs(
  document: NodeFlowDocument,
  options: NodeFlowReferenceInputsOptions,
): NodeFlowDocument {
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const target = nodesById.get(options.targetNodeId);
  if (!target) return document;
  if (target.type !== "video") return document;
  const videoDraft = target.draft.video;
  if (!videoDraft) return document;
  if (!Array.isArray(options.imageNodeIds) || options.imageNodeIds.length === 0) return document;

  const existingPairs = new Set(document.edges.map((edge) => `${edge.source}\u0000${edge.target}`));
  const existingIds = new Set(document.edges.map((edge) => edge.id));
  const newEdges: NodeFlowEdge[] = [];
  let usableImages = 0;

  options.imageNodeIds.forEach((imageNodeId, index) => {
    const imageNode = nodesById.get(imageNodeId);
    if (!imageNode) return;
    if (imageNode.type !== "image" || !imageNode.media) return;
    usableImages += 1;
    const pairKey = `${imageNodeId}\u0000${options.targetNodeId}`;
    if (existingPairs.has(pairKey)) return;
    const edgeId = options.edgeIds[index];
    if (typeof edgeId !== "string" || existingIds.has(edgeId)) return;
    existingPairs.add(pairKey);
    existingIds.add(edgeId);
    newEdges.push({ id: edgeId, source: imageNodeId, target: options.targetNodeId });
  });

  if (usableImages === 0) return document;
  const modeApplied = videoDraft.mode === "reference";
  if (newEdges.length === 0 && modeApplied) return document;

  const nodes = modeApplied
    ? document.nodes
    : document.nodes.map((node) =>
        node.id === target.id ? withVideoMode(node, videoDraft, "reference") : node,
      );
  return {
    ...document,
    nodes,
    edges: newEdges.length === 0 ? document.edges : [...document.edges, ...newEdges],
  };
}

/**
 * Executable tail-frame→first-frame chain: report pairs that actually have a source media URL to
 * grab a tail frame from, carrying `tailTime`, `sourceMediaUrl` and the next shot's current mode.
 * Each pair can be executed as: capture tail frame at `tailTime` → insert image → first-frame link.
 */
export function getNodeFlowFirstFrameChainPlan(
  document: NodeFlowDocument,
  report?: NodeFlowConsistencyReport,
): NodeFlowConsistencyPair[] {
  const source = report ?? getNodeFlowConsistencyReport(document);
  return source.pairs.filter((pair) => pair.sourceMediaUrl !== null).map((pair) => ({ ...pair }));
}
