import {
  type FlowAgentEdgeSummary,
  type FlowAgentNodeSummary,
  type FlowAgentOperation,
  MAX_NODE_FLOW_PROMPT_LENGTH,
  mediaReferenceSchema,
  type NodeFlowDocument,
  type NodeFlowNode,
} from "@repo/shared";
import {
  createNodeFlowNode,
  getNodeFlowNodeSize,
  isNodeFlowConnectionTypeAllowed,
  isNodeFlowNodeLocked,
} from "./node-flow";
import { pruneNodeFlowGroups } from "./node-flow-groups";
import { removeMissingNodeFlowMentions } from "./node-flow-references";
import { pruneNodeFlowStacks } from "./node-flow-stacks";
import { withoutNodeFlowTimelineShots } from "./node-flow-timeline";

export type NodeFlowEdge = NodeFlowDocument["edges"][number];

export type FlowAgentExtendedOperation =
  | {
      type: "update_node";
      nodeId: string;
      title?: string;
      text?: string;
      prompt?: string;
    }
  | {
      type: "remove_node";
      nodeId: string;
    }
  | {
      type: "disconnect";
      source: string;
      target: string;
    };

export type FlowAgentApplicableOperation = FlowAgentOperation | FlowAgentExtendedOperation;

export interface FlowAgentPlanStateInput {
  nodes: readonly NodeFlowNode[];
  edges: readonly NodeFlowEdge[];
  runs?: NodeFlowDocument["runs"];
}

export interface ApplyFlowAgentOperationsOptions {
  createId?: () => string;
  defaultTitle?: (nodeType: "text" | "image" | "video" | "audio") => string;
  anchorOrigin?: { x: number; y: number };
}

export interface ApplyFlowAgentOperationsResult {
  nodes: NodeFlowNode[];
  edges: NodeFlowEdge[];
  appliedCount: number;
  idMap: Record<string, string>;
  warnings: string[];
}

const MAX_CANVAS_NODES = 200;
const MAX_CANVAS_EDGES = 400;
const MAX_NODE_TITLE_LENGTH = 200;
const MAX_SERIALIZED_NODES = 100;
const MAX_SERIALIZED_EDGES = 200;
const MAX_SERIALIZED_TEXT_LENGTH = 4_000;
const DEFAULT_ORIGIN = { x: 120, y: 120 };
const COLUMN_STEP = 500;
const ROW_STEP = 340;

function snapToGrid(value: number): number {
  return Math.round(value / 15) * 15;
}

function defaultNodeTitle(nodeType: "text" | "image" | "video" | "audio"): string {
  const labels = {
    text: "Text",
    image: "Image",
    video: "Video",
    audio: "Audio",
  } as const;
  return labels[nodeType];
}

function computePlacementOrigin(
  nodes: readonly NodeFlowNode[],
  anchorOrigin?: { x: number; y: number },
): { x: number; y: number } {
  if (anchorOrigin) {
    return { x: snapToGrid(anchorOrigin.x), y: snapToGrid(anchorOrigin.y) };
  }
  if (nodes.length === 0) return { ...DEFAULT_ORIGIN };
  let maxRight = -Infinity;
  let minTop = Infinity;
  for (const node of nodes) {
    const size = getNodeFlowNodeSize(node);
    maxRight = Math.max(maxRight, node.position.x + size.width);
    minTop = Math.min(minTop, node.position.y);
  }
  return {
    x: snapToGrid(maxRight + 120),
    y: snapToGrid(minTop),
  };
}

function isLockedNode(state: FlowAgentPlanStateInput, nodeId: string): boolean {
  if (!state.runs || state.runs.length === 0) return false;
  return isNodeFlowNodeLocked(state as NodeFlowDocument, nodeId);
}

/**
 * Deterministically applies typed Flow Agent graph operations onto a canvas node/edge state.
 * Resolves `refId` mappings across `add_node`, updates, removals, and `connect`/`disconnect`,
 * staggers newly added positions outside existing bounds, and collects non-fatal warnings.
 */
export function applyFlowAgentOperations(
  state: FlowAgentPlanStateInput,
  operations: readonly FlowAgentApplicableOperation[],
  options: ApplyFlowAgentOperationsOptions = {},
): ApplyFlowAgentOperationsResult {
  const createId = options.createId ?? (() => crypto.randomUUID());
  const resolveDefaultTitle = options.defaultTitle ?? defaultNodeTitle;

  let nodes: NodeFlowNode[] = [...state.nodes];
  let edges: NodeFlowEdge[] = [...state.edges];
  const idMap: Record<string, string> = {};
  const warnings: string[] = [];
  let appliedCount = 0;

  const origin = computePlacementOrigin(state.nodes, options.anchorOrigin);
  const occupiedCells = new Set<string>();
  let nextAutoIndex = 0;

  const resolveId = (refOrId: string): string => idMap[refOrId] ?? refOrId;

  for (const op of operations) {
    switch (op.type) {
      case "add_node": {
        if (idMap[op.refId]) {
          warnings.push(`Duplicate refId "${op.refId}" skipped.`);
          break;
        }
        if (nodes.length >= MAX_CANVAS_NODES) {
          warnings.push(`Canvas node limit (${MAX_CANVAS_NODES}) reached; skipped "${op.refId}".`);
          break;
        }
        const col = op.column ?? nextAutoIndex % 3;
        let row = op.row ?? Math.floor(nextAutoIndex / 3);
        nextAutoIndex += 1;
        while (occupiedCells.has(`${col}:${row}`)) {
          row += 1;
        }
        occupiedCells.add(`${col}:${row}`);

        const position = {
          x: origin.x + col * COLUMN_STEP,
          y: origin.y + row * ROW_STEP,
        };
        const id = createId();
        idMap[op.refId] = id;

        const title = (op.title?.trim() || resolveDefaultTitle(op.nodeType)).slice(
          0,
          MAX_NODE_TITLE_LENGTH,
        );
        const rawText = op.nodeType === "text" ? (op.text ?? op.prompt ?? "") : undefined;
        const rawPrompt = op.nodeType !== "text" ? (op.prompt ?? op.text ?? "") : undefined;

        const node = createNodeFlowNode(op.nodeType, position, {
          id,
          title,
          ...(rawText !== undefined && {
            text: rawText.slice(0, MAX_NODE_FLOW_PROMPT_LENGTH),
          }),
          ...(rawPrompt !== undefined && {
            prompt: rawPrompt.slice(0, MAX_NODE_FLOW_PROMPT_LENGTH),
          }),
        });
        nodes.push(node);
        appliedCount += 1;
        break;
      }

      case "update_text": {
        const targetId = resolveId(op.nodeId);
        const index = nodes.findIndex((item) => item.id === targetId);
        if (index === -1) {
          warnings.push(`Node "${op.nodeId}" not found for update_text.`);
          break;
        }
        const existing = nodes[index];
        if (existing.type !== "text") {
          warnings.push(
            `Node "${op.nodeId}" is a ${existing.type} node and does not support update_text.`,
          );
          break;
        }
        if (isLockedNode(state, targetId)) {
          warnings.push(`Node "${op.nodeId}" is locked by an active generation.`);
          break;
        }
        nodes[index] = {
          ...existing,
          text: op.text.slice(0, MAX_NODE_FLOW_PROMPT_LENGTH),
          ...(op.title !== undefined && { title: op.title.slice(0, MAX_NODE_TITLE_LENGTH) }),
        };
        appliedCount += 1;
        break;
      }

      case "update_prompt": {
        const targetId = resolveId(op.nodeId);
        const index = nodes.findIndex((item) => item.id === targetId);
        if (index === -1) {
          warnings.push(`Node "${op.nodeId}" not found for update_prompt.`);
          break;
        }
        const existing = nodes[index];
        if (existing.type !== "image" && existing.type !== "video") {
          warnings.push(
            `Node "${op.nodeId}" is a ${existing.type} node and does not support update_prompt.`,
          );
          break;
        }
        if (isLockedNode(state, targetId)) {
          warnings.push(`Node "${op.nodeId}" is locked by an active generation.`);
          break;
        }
        nodes[index] = {
          ...existing,
          ...(op.title !== undefined && { title: op.title.slice(0, MAX_NODE_TITLE_LENGTH) }),
          draft: {
            ...existing.draft,
            prompt: op.prompt.slice(0, MAX_NODE_FLOW_PROMPT_LENGTH),
            promptParts: undefined,
          },
        };
        appliedCount += 1;
        break;
      }

      case "update_node": {
        const targetId = resolveId(op.nodeId);
        const index = nodes.findIndex((item) => item.id === targetId);
        if (index === -1) {
          warnings.push(`Node "${op.nodeId}" not found for update_node.`);
          break;
        }
        if (isLockedNode(state, targetId)) {
          warnings.push(`Node "${op.nodeId}" is locked by an active generation.`);
          break;
        }
        const existing = nodes[index];
        nodes[index] = {
          ...existing,
          ...(op.title !== undefined && { title: op.title.slice(0, MAX_NODE_TITLE_LENGTH) }),
          ...(op.text !== undefined && { text: op.text.slice(0, MAX_NODE_FLOW_PROMPT_LENGTH) }),
          ...(op.prompt !== undefined && {
            draft: {
              ...existing.draft,
              prompt: op.prompt.slice(0, MAX_NODE_FLOW_PROMPT_LENGTH),
              promptParts: undefined,
            },
          }),
        };
        appliedCount += 1;
        break;
      }

      case "remove_node": {
        const targetId = resolveId(op.nodeId);
        if (!nodes.some((item) => item.id === targetId)) {
          warnings.push(`Node "${op.nodeId}" not found for remove_node.`);
          break;
        }
        if (isLockedNode(state, targetId)) {
          warnings.push(`Node "${op.nodeId}" is locked by an active generation.`);
          break;
        }
        nodes = nodes.filter((item) => item.id !== targetId);
        edges = edges.filter((edge) => edge.source !== targetId && edge.target !== targetId);
        appliedCount += 1;
        break;
      }

      case "connect": {
        const source = resolveId(op.source);
        const target = resolveId(op.target);
        const sourceNode = nodes.find((item) => item.id === source);
        if (!sourceNode) {
          warnings.push(`Source node "${op.source}" not found for connect.`);
          break;
        }
        const targetIndex = nodes.findIndex((item) => item.id === target);
        if (targetIndex === -1) {
          warnings.push(`Target node "${op.target}" not found for connect.`);
          break;
        }
        const targetNode = nodes[targetIndex];
        if (source === target) {
          warnings.push(`Cannot connect node "${op.source}" to itself.`);
          break;
        }
        if (isLockedNode(state, target)) {
          warnings.push(`Target node "${op.target}" is locked by an active generation.`);
          break;
        }
        if (!isNodeFlowConnectionTypeAllowed(sourceNode.type, targetNode.type)) {
          warnings.push(
            `Skipped incompatible ${sourceNode.type} -> ${targetNode.type} edge (${op.source} -> ${op.target}).`,
          );
          break;
        }
        if (edges.some((edge) => edge.source === source && edge.target === target)) {
          warnings.push(`Connection ${op.source} -> ${op.target} already exists.`);
          break;
        }
        if (edges.length >= MAX_CANVAS_EDGES) {
          warnings.push(`Canvas edge limit (${MAX_CANVAS_EDGES}) reached.`);
          break;
        }
        edges.push({ id: createId(), source, target });
        appliedCount += 1;
        break;
      }

      case "disconnect": {
        const source = resolveId(op.source);
        const target = resolveId(op.target);
        const matchCount = edges.filter(
          (edge) => edge.source === source && edge.target === target,
        ).length;
        if (matchCount === 0) {
          warnings.push(`Connection ${op.source} -> ${op.target} not found for disconnect.`);
          break;
        }
        if (isLockedNode(state, target)) {
          warnings.push(`Target node "${op.target}" is locked by an active generation.`);
          break;
        }
        edges = edges.filter((edge) => !(edge.source === source && edge.target === target));
        appliedCount += 1;
        break;
      }
    }
  }

  return { nodes, edges, appliedCount, idMap, warnings };
}

/**
 * Serializes the current canvas graph into compact summaries matching `flowAgentPlanRequestSchema`.
 */
export function serializeFlowAgentGraph(document: Pick<NodeFlowDocument, "nodes" | "edges">): {
  nodes: FlowAgentNodeSummary[];
  edges: FlowAgentEdgeSummary[];
} {
  const nodes: FlowAgentNodeSummary[] = document.nodes
    .slice(0, MAX_SERIALIZED_NODES)
    .map((node) => {
      const title = node.title.trim().slice(0, 255);
      const text = node.text?.trim().slice(0, MAX_SERIALIZED_TEXT_LENGTH);
      const prompt = node.draft.prompt.trim().slice(0, MAX_SERIALIZED_TEXT_LENGTH);
      return {
        id: node.id,
        type: node.type,
        ...(title && { title }),
        ...(text && { text }),
        ...(prompt && { prompt }),
        ...(node.media ? { hasMedia: true } : {}),
      };
    });
  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges: FlowAgentEdgeSummary[] = document.edges
    .filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target))
    .slice(0, MAX_SERIALIZED_EDGES)
    .map((edge) => ({ source: edge.source, target: edge.target }));
  return { nodes, edges };
}

/**
 * Traverses incoming edges backwards from `nodeId` (breadth-first, cycle-safe) and collects
 * non-empty text/prompt contents from connected upstream nodes.
 */
export function collectUpstreamNodeTexts(
  document: Pick<NodeFlowDocument, "nodes" | "edges">,
  nodeId: string,
  maxItems = 8,
): string[] {
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const incomingByTarget = new Map<string, NodeFlowEdge[]>();
  for (const edge of document.edges) {
    const list = incomingByTarget.get(edge.target);
    if (list) list.push(edge);
    else incomingByTarget.set(edge.target, [edge]);
  }
  for (const list of incomingByTarget.values()) {
    list.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity));
  }

  const visited = new Set<string>([nodeId]);
  const queue: string[] = [nodeId];
  const texts: string[] = [];

  while (queue.length > 0 && texts.length < maxItems) {
    const currentId = queue.shift()!;
    const incoming = incomingByTarget.get(currentId) ?? [];
    for (const edge of incoming) {
      if (visited.has(edge.source)) continue;
      visited.add(edge.source);
      queue.push(edge.source);

      const sourceNode = nodesById.get(edge.source);
      if (!sourceNode) continue;
      const media = sourceNode.media;
      const body =
        sourceNode.type === "text"
          ? (sourceNode.text ?? "").trim()
          : sourceNode.draft.prompt.trim() ||
            (media
              ? [
                  sourceNode.type,
                  media.width && media.height && `${media.width}x${media.height}`,
                  media.duration && `${media.duration}s`,
                ]
                  .filter(Boolean)
                  .join(", ")
              : "");
      if (!body) continue;
      const title = sourceNode.title.trim();
      const entry = (title ? `${title}: ${body}` : body).slice(0, MAX_NODE_FLOW_PROMPT_LENGTH);
      texts.push(entry);
      if (texts.length >= maxItems) break;
    }
  }

  return texts;
}

/**
 * Traverses incoming edges backwards from `nodeId` (breadth-first, cycle-safe) and collects
 * deduplicated valid image media references from upstream `image` nodes, capped at `maxItems`.
 */
export function collectUpstreamNodeImages(
  document: Pick<NodeFlowDocument, "nodes" | "edges">,
  nodeId: string,
  maxItems = 4,
): string[] {
  if (maxItems <= 0) return [];
  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const incomingByTarget = new Map<string, NodeFlowEdge[]>();
  for (const edge of document.edges) {
    const list = incomingByTarget.get(edge.target);
    if (list) list.push(edge);
    else incomingByTarget.set(edge.target, [edge]);
  }
  for (const list of incomingByTarget.values()) {
    list.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity));
  }

  const visited = new Set<string>([nodeId]);
  const queue: string[] = [nodeId];
  const seenUrls = new Set<string>();
  const images: string[] = [];

  while (queue.length > 0 && images.length < maxItems) {
    const currentId = queue.shift()!;
    const incoming = incomingByTarget.get(currentId) ?? [];
    for (const edge of incoming) {
      if (visited.has(edge.source)) continue;
      visited.add(edge.source);
      queue.push(edge.source);

      const sourceNode = nodesById.get(edge.source);
      if (sourceNode?.type !== "image") continue;
      const url = sourceNode.media?.url;
      if (!url || seenUrls.has(url)) continue;
      if (!mediaReferenceSchema.safeParse(url).success) continue;
      seenUrls.add(url);
      images.push(url);
      if (images.length >= maxItems) break;
    }
  }

  return images;
}

/**
 * Commits a batch of Flow Agent operations through an editor `commit` function, pruning any
 * orphaned groups if nodes were removed.
 */
export function commitFlowAgentOperations(
  commit: (update: (document: NodeFlowDocument) => NodeFlowDocument) => boolean,
  operations: readonly FlowAgentApplicableOperation[],
  options?: ApplyFlowAgentOperationsOptions,
): ApplyFlowAgentOperationsResult | null {
  let result: ApplyFlowAgentOperationsResult | null = null;
  const committed = commit((document) => {
    const applied = applyFlowAgentOperations(document, operations, options);
    result = applied;
    if (applied.appliedCount === 0) return document;
    const next = { ...document, nodes: applied.nodes, edges: applied.edges };
    const nextIds = new Set(applied.nodes.map((node) => node.id));
    const removedIds = new Set(
      document.nodes.filter((node) => !nextIds.has(node.id)).map((node) => node.id),
    );
    const synced = removeMissingNodeFlowMentions(next, document);
    return removedIds.size > 0
      ? pruneNodeFlowStacks(pruneNodeFlowGroups(withoutNodeFlowTimelineShots(synced, removedIds)))
      : synced;
  });
  return committed ? result : null;
}

export function createFlowAgentApplier(
  commit: (update: (document: NodeFlowDocument) => NodeFlowDocument) => boolean,
  translateMediaTitle: (nodeType: "text" | "image" | "video" | "audio") => string,
) {
  return (
    operations: readonly FlowAgentApplicableOperation[],
    options?: ApplyFlowAgentOperationsOptions,
  ) =>
    commitFlowAgentOperations(commit, operations, {
      defaultTitle: translateMediaTitle,
      ...options,
    });
}
