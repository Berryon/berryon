import {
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
import { decodeFlowAgentPrompt } from "./node-flow-agent-prompt";
import { applyFlowAgentSettings } from "./node-flow-agent-settings";
import { pruneNodeFlowGroups } from "./node-flow-groups";
import { fitNodeFlowFormat, getNodeFlowTextSize } from "./node-flow-node-size";
import { findFreeNodeFlowPosition, layoutNodeFlowGrid, NODE_FLOW_GAP } from "./node-flow-placement";
import { removeMissingNodeFlowMentions } from "./node-flow-references";
import { pruneNodeFlowStacks } from "./node-flow-stacks";
import { withoutNodeFlowTimelineShots } from "./node-flow-timeline";

export type NodeFlowEdge = NodeFlowDocument["edges"][number];

export interface FlowAgentPlanStateInput {
  nodes: readonly NodeFlowNode[];
  edges: readonly NodeFlowEdge[];
  runs?: NodeFlowDocument["runs"];
}

export interface ApplyFlowAgentOperationsOptions {
  createId?: () => string;
  defaultTitle?: (nodeType: "text" | "image" | "video" | "audio") => string;
  anchorOrigin?: { x: number; y: number };
  newDraft?: (
    nodeType: "image" | "video",
  ) => Partial<Pick<NodeFlowNode["draft"], "count" | "image" | "video">>;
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
const DEFAULT_ORIGIN = { x: 120, y: 120 };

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
    x: Math.ceil((maxRight + NODE_FLOW_GAP.x) / 15) * 15,
    y: snapToGrid(minTop),
  };
}

export function countFlowAgentInputs(
  nodes: readonly NodeFlowNode[],
  edges: readonly NodeFlowEdge[],
  nodeId: string,
) {
  const types = new Map(nodes.map((node) => [node.id, node.type]));
  const sources = edges.filter((edge) => edge.target === nodeId);
  const count = (type: NodeFlowNode["type"]) =>
    sources.filter((edge) => types.get(edge.source) === type).length;
  return { images: count("image"), clips: count("video") };
}

function reaches(edges: readonly NodeFlowEdge[], from: string, to: string): boolean {
  const seen = new Set([from]);
  const pending = [from];
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    if (id === to) return true;
    for (const edge of edges) {
      if (edge.source !== id || seen.has(edge.target)) continue;
      seen.add(edge.target);
      pending.push(edge.target);
    }
  }
  return false;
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
  operations: readonly FlowAgentOperation[],
  options: ApplyFlowAgentOperationsOptions = {},
): ApplyFlowAgentOperationsResult {
  const createId = options.createId ?? (() => crypto.randomUUID());
  const resolveDefaultTitle = options.defaultTitle ?? defaultNodeTitle;

  let nodes: NodeFlowNode[] = [...state.nodes];
  let edges: NodeFlowEdge[] = [...state.edges];
  const idMap: Record<string, string> = {};
  const warnings: string[] = [];
  let appliedCount = 0;

  const occupiedCells = new Set<string>();
  const cells = new Map<string, { column: number; row: number }>();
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

        const id = createId();
        idMap[op.refId] = id;

        const title = (op.title?.trim() || resolveDefaultTitle(op.nodeType)).slice(
          0,
          MAX_NODE_TITLE_LENGTH,
        );
        const rawText = op.nodeType === "text" ? (op.text ?? op.prompt ?? "") : undefined;
        const rawPrompt = op.nodeType !== "text" ? (op.prompt ?? op.text ?? "") : undefined;

        const node = createNodeFlowNode(
          op.nodeType,
          { ...DEFAULT_ORIGIN },
          {
            ...(op.nodeType === "image" || op.nodeType === "video"
              ? options.newDraft?.(op.nodeType)
              : undefined),
            id,
            title,
            ...(rawText !== undefined && {
              text: rawText.slice(0, MAX_NODE_FLOW_PROMPT_LENGTH),
            }),
            ...(rawPrompt !== undefined && {
              prompt: rawPrompt.slice(0, MAX_NODE_FLOW_PROMPT_LENGTH),
            }),
          },
        );
        const configured = op.settings
          ? applyFlowAgentSettings(node, op.settings, { images: 0, clips: 0 })
          : { draft: node.draft };
        if ("error" in configured) {
          warnings.push(`"${op.refId}": ${configured.error}`);
          break;
        }
        nodes.push(fitNodeFlowFormat({ ...node, draft: configured.draft }));
        cells.set(id, { column: col, row });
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
        const existing = nodes[index];
        if (op.text !== undefined && existing.type !== "text") {
          warnings.push(`"${op.nodeId}" is a ${existing.type} node and has no text field.`);
          break;
        }
        if (op.prompt !== undefined && existing.type !== "image" && existing.type !== "video") {
          warnings.push(`"${op.nodeId}" is a ${existing.type} node and has no prompt field.`);
          break;
        }
        if (isLockedNode(state, targetId)) {
          warnings.push(`Node "${op.nodeId}" is locked by an active generation.`);
          break;
        }
        const promptParts =
          op.prompt === undefined ? undefined : decodeFlowAgentPrompt(op.prompt, existing.draft);
        if (promptParts === null) {
          warnings.push(
            `The new prompt for "${op.nodeId}" must keep each [[n]] reference marker exactly once.`,
          );
          break;
        }
        const autoSized =
          op.text !== undefined &&
          !existing.userResized &&
          existing.size?.height === getNodeFlowTextSize(existing.text).height;
        const edited = {
          ...existing,
          ...(autoSized && { size: getNodeFlowTextSize(op.text) }),
          ...(op.title !== undefined && { title: op.title.slice(0, MAX_NODE_TITLE_LENGTH) }),
          ...(op.text !== undefined && { text: op.text.slice(0, MAX_NODE_FLOW_PROMPT_LENGTH) }),
          ...(op.prompt !== undefined && {
            draft: {
              ...existing.draft,
              prompt: op.prompt.slice(0, MAX_NODE_FLOW_PROMPT_LENGTH),
              promptParts,
            },
          }),
        };
        const configured = op.settings
          ? applyFlowAgentSettings(
              edited,
              op.settings,
              countFlowAgentInputs(nodes, edges, targetId),
            )
          : { draft: edited.draft };
        if ("error" in configured) {
          warnings.push(`"${op.nodeId}": ${configured.error}`);
          break;
        }
        const updated = { ...edited, draft: configured.draft };
        nodes[index] = op.settings ? fitNodeFlowFormat(updated) : updated;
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
        if (reaches(edges, target, source)) {
          warnings.push(`Connecting ${op.source} -> ${op.target} would create a loop.`);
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

  if (cells.size > 0) nodes = placeNewNodes(nodes, cells, options.anchorOrigin);
  return { nodes, edges, appliedCount, idMap, warnings };
}

function placeNewNodes(
  nodes: readonly NodeFlowNode[],
  cells: ReadonlyMap<string, { column: number; row: number }>,
  anchorOrigin?: { x: number; y: number },
): NodeFlowNode[] {
  const existing = nodes.filter((node) => !cells.has(node.id));
  const added = nodes.flatMap((node) => {
    const cell = cells.get(node.id);
    return cell ? [{ id: node.id, ...cell, ...getNodeFlowNodeSize(node) }] : [];
  });
  const origin = computePlacementOrigin(existing, anchorOrigin);
  let positions = layoutNodeFlowGrid(added, origin);
  if (anchorOrigin && added.length) {
    const right = Math.max(...added.map((cell) => positions.get(cell.id)!.x + cell.width));
    const bottom = Math.max(...added.map((cell) => positions.get(cell.id)!.y + cell.height));
    const free = findFreeNodeFlowPosition(existing, {
      ...origin,
      width: right - origin.x,
      height: bottom - origin.y,
    });
    positions = layoutNodeFlowGrid(added, free);
  }
  return nodes.map((node) => {
    const position = positions.get(node.id);
    return position ? { ...node, position } : node;
  });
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

/** Also prunes groups, stacks, timeline shots and mentions left behind by removed nodes. */
export function applyFlowAgentOperationsToDocument(
  document: NodeFlowDocument,
  operations: readonly FlowAgentOperation[],
  options?: ApplyFlowAgentOperationsOptions,
): { document: NodeFlowDocument; result: ApplyFlowAgentOperationsResult } {
  const result = applyFlowAgentOperations(document, operations, options);
  if (result.appliedCount === 0) return { document, result };
  const next = { ...document, nodes: result.nodes, edges: result.edges };
  const nextIds = new Set(result.nodes.map((node) => node.id));
  const removedIds = new Set(
    document.nodes.filter((node) => !nextIds.has(node.id)).map((node) => node.id),
  );
  const synced = removeMissingNodeFlowMentions(next, document);
  return {
    document:
      removedIds.size > 0
        ? pruneNodeFlowStacks(pruneNodeFlowGroups(withoutNodeFlowTimelineShots(synced, removedIds)))
        : synced,
    result,
  };
}

export function commitFlowAgentOperations(
  commit: (update: (document: NodeFlowDocument) => NodeFlowDocument) => boolean,
  operations: readonly FlowAgentOperation[],
  options?: ApplyFlowAgentOperationsOptions,
): ApplyFlowAgentOperationsResult | null {
  let result: ApplyFlowAgentOperationsResult | null = null;
  const committed = commit((document) => {
    const applied = applyFlowAgentOperationsToDocument(document, operations, options);
    result = applied.result;
    return applied.document;
  });
  return committed ? result : null;
}

export function createFlowAgentApplier(
  commit: (update: (document: NodeFlowDocument) => NodeFlowDocument) => boolean,
  translateMediaTitle: (nodeType: "text" | "image" | "video" | "audio") => string,
) {
  return (operations: readonly FlowAgentOperation[], options?: ApplyFlowAgentOperationsOptions) =>
    commitFlowAgentOperations(commit, operations, {
      defaultTitle: translateMediaTitle,
      ...options,
    });
}
