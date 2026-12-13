import {
  type FlowTemplatePayload,
  flowTemplatePayloadSchema,
  MAX_FLOW_TEMPLATE_EDGES,
  MAX_FLOW_TEMPLATE_NODES,
  MAX_FLOW_TEMPLATE_PAYLOAD_BYTES,
  MAX_FLOW_TEMPLATE_RUNS,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowPromptPart,
  type NodeFlowRunRecord,
} from "@repo/shared";

type NodeFlowResultBatch = NonNullable<NodeFlowNode["resultHistory"]>[number];

/**
 * Resolves which canvas nodes a template save should extract. A group "save as template" seed is
 * honoured only for the form that the seed itself opened; every normal save uses the live canvas
 * selection so a stale seed can never leak into a later "Save selection as template".
 */
export function resolveNodeFlowTemplateTargetIds(input: {
  formOpen: boolean;
  intentActive: boolean;
  intentNodeIds?: readonly string[];
  selectedIds: readonly string[];
}): string[] {
  if (input.formOpen && input.intentActive && input.intentNodeIds) {
    return [...input.intentNodeIds];
  }
  return [...input.selectedIds];
}

const MAX_DOCUMENT_NODES = 200;
const MAX_DOCUMENT_EDGES = 400;
const MAX_DOCUMENT_RUNS = 100;

export type NodeFlowDocumentLimit = "nodes" | "edges" | "runs";

/** Typed capacity failure so the UI can name the dimension that overflowed. */
export class NodeFlowTemplateDocumentTooLargeError extends Error {
  readonly limit: NodeFlowDocumentLimit;

  constructor(limit: NodeFlowDocumentLimit) {
    super("Flow is too large");
    this.name = "NodeFlowTemplateDocumentTooLargeError";
    this.limit = limit;
  }
}

function templateTooLarge(): Error {
  return new Error("Template is too large");
}

function documentTooLarge(limit: NodeFlowDocumentLimit): Error {
  return new NodeFlowTemplateDocumentTooLargeError(limit);
}

const DOCUMENT_LIMIT_ERROR_KEYS: Record<NodeFlowDocumentLimit, string> = {
  nodes: "template.applyTooLargeNodes",
  edges: "template.applyTooLargeEdges",
  runs: "template.applyTooLargeRuns",
};

/** Localized message key for a template apply failure (capacity errors name their dimension). */
export function getNodeFlowTemplateApplyErrorKey(error: unknown): string {
  if (error instanceof NodeFlowTemplateDocumentTooLargeError) {
    return DOCUMENT_LIMIT_ERROR_KEYS[error.limit];
  }
  if (error instanceof Error && error.message === "Template is too large")
    return "template.applyTemplateTooLarge";
  return "template.applyFailed";
}

function templatePayloadBytes(payload: FlowTemplatePayload): number {
  return new TextEncoder().encode(JSON.stringify(payload)).length;
}

function getPositionBounds(nodes: readonly NodeFlowNode[]): { minX: number; minY: number } {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  for (const node of nodes) {
    minX = Math.min(minX, node.position.x);
    minY = Math.min(minY, node.position.y);
  }
  return { minX: Number.isFinite(minX) ? minX : 0, minY: Number.isFinite(minY) ? minY : 0 };
}

/**
 * Extracts a self-contained, position-normalized template slice from a flow document.
 *
 * Nodes keep their document order and are copied (never mutated). Positions move so the selection
 * bounding box starts at (0, 0). Only edges between selected nodes and runs owned by selected nodes
 * are kept; node references to excluded runs/selected-outside nodes are cleaned so the payload
 * stays schema-valid and portable.
 *
 * Throws `Select nodes first` for an empty selection (after ignoring unknown ids) and
 * `Template is too large` when the frozen template limits (nodes/edges/runs/serialized bytes) are
 * exceeded.
 */
export function extractNodeFlowTemplate(
  document: NodeFlowDocument,
  nodeIds: readonly string[],
): FlowTemplatePayload {
  const requested = new Set(nodeIds);
  const selectedNodes = document.nodes.filter((node) => requested.has(node.id));
  if (selectedNodes.length === 0) throw new Error("Select nodes first");
  if (selectedNodes.length > MAX_FLOW_TEMPLATE_NODES) throw templateTooLarge();

  const selectedIds = new Set(selectedNodes.map((node) => node.id));
  const internalEdges = document.edges.filter(
    (edge) => selectedIds.has(edge.source) && selectedIds.has(edge.target),
  );
  if (internalEdges.length > MAX_FLOW_TEMPLATE_EDGES) throw templateTooLarge();

  const includedRuns = document.runs.filter((run) => selectedIds.has(run.nodeId));
  if (includedRuns.length > MAX_FLOW_TEMPLATE_RUNS) throw templateTooLarge();
  const includedRunIds = new Set(includedRuns.map((run) => run.id));
  const { minX, minY } = getPositionBounds(selectedNodes);

  const nodes = selectedNodes.map((node) => {
    const copy = structuredClone(node);
    copy.position = { x: copy.position.x - minX, y: copy.position.y - minY };
    copy.origin = copy.origin && includedRunIds.has(copy.origin.runId) ? copy.origin : null;
    if (copy.resultHistory) {
      const keptBatches = copy.resultHistory.filter((batch) => includedRunIds.has(batch.runId));
      if (keptBatches.length > 0) copy.resultHistory = keptBatches;
      else delete copy.resultHistory;
    }
    if (copy.resultPreview && !includedRunIds.has(copy.resultPreview.runId)) {
      delete copy.resultPreview;
    }
    if (copy.draft.promptParts) {
      copy.draft.promptParts = copy.draft.promptParts.filter(
        (part) => part.type !== "reference" || selectedIds.has(part.nodeId),
      );
    }
    return copy;
  });

  const payload: FlowTemplatePayload = {
    nodes,
    edges: internalEdges.map((edge) => ({ ...edge })),
    runs: includedRuns.map((run) => structuredClone(run)),
  };
  if (templatePayloadBytes(payload) > MAX_FLOW_TEMPLATE_PAYLOAD_BYTES) throw templateTooLarge();
  return payload;
}

/**
 * Applies a validated template payload to a document at the given canvas anchor.
 *
 * Every node, edge and run receives a fresh id; all intra-template references (edges, run owners,
 * `origin`/`resultHistory`/`resultPreview`, `draft.promptParts`, run prompts and run inputs) are
 * remapped. References to payload ids that do not exist are dropped (or nulled for `origin`) so the
 * merged document stays schema-valid. The input document and payload are not mutated.
 *
 * Throws `Invalid template` when the payload fails the frozen schema and `Flow is too large` when
 * the merged document would exceed the node/edge/run limits.
 */
export function applyNodeFlowTemplate(
  document: NodeFlowDocument,
  payload: FlowTemplatePayload,
  anchor: { x: number; y: number },
): { document: NodeFlowDocument; nodeIds: string[] } {
  const parsed = flowTemplatePayloadSchema.safeParse(payload);
  if (!parsed.success) throw new Error("Invalid template");
  const template = parsed.data;

  const nodeIdMap = new Map<string, string>();
  const newNodeIds: string[] = [];
  for (const node of template.nodes) {
    const newId = crypto.randomUUID();
    newNodeIds.push(newId);
    if (!nodeIdMap.has(node.id)) nodeIdMap.set(node.id, newId);
  }

  const newRuns: NodeFlowRunRecord[] = [];
  const runIdMap = new Map<string, string>();
  for (const run of template.runs) {
    const newNodeId = nodeIdMap.get(run.nodeId);
    if (!newNodeId) continue;
    const newRunId = crypto.randomUUID();
    if (!runIdMap.has(run.id)) runIdMap.set(run.id, newRunId);
    const copy = structuredClone(run);
    copy.id = newRunId;
    copy.nodeId = newNodeId;
    if (copy.promptParts) copy.promptParts = remapPromptParts(copy.promptParts, nodeIdMap);
    copy.inputs = copy.inputs.flatMap((input) => {
      const mapped = nodeIdMap.get(input.nodeId);
      return mapped ? [{ nodeId: mapped, media: structuredClone(input.media) }] : [];
    });
    newRuns.push(copy);
  }

  const { minX, minY } = getPositionBounds(template.nodes);
  const newNodes = template.nodes.map((node, index) => {
    const newId = newNodeIds[index] ?? crypto.randomUUID();
    const copy = structuredClone(node);
    copy.id = newId;
    copy.position = {
      x: anchor.x + (copy.position.x - minX),
      y: anchor.y + (copy.position.y - minY),
    };
    if (copy.origin) {
      const mappedRunId = runIdMap.get(copy.origin.runId);
      copy.origin = mappedRunId ? { runId: mappedRunId, mediaId: copy.origin.mediaId } : null;
    }
    if (copy.resultHistory) {
      const batches = copy.resultHistory.flatMap((batch: NodeFlowResultBatch) => {
        const mappedRunId = runIdMap.get(batch.runId);
        return mappedRunId ? [{ runId: mappedRunId, mediaIds: [...batch.mediaIds] }] : [];
      });
      if (batches.length > 0) copy.resultHistory = batches;
      else delete copy.resultHistory;
    }
    if (copy.resultPreview) {
      const mappedRunId = runIdMap.get(copy.resultPreview.runId);
      if (mappedRunId) {
        copy.resultPreview = { runId: mappedRunId, mediaId: copy.resultPreview.mediaId };
      } else {
        delete copy.resultPreview;
      }
    }
    if (copy.draft.promptParts) {
      copy.draft.promptParts = remapPromptParts(copy.draft.promptParts, nodeIdMap);
    }
    if (copy.playlist) {
      copy.playlist = {
        ...copy.playlist,
        clips: copy.playlist.clips.flatMap((clip) => {
          const mapped = nodeIdMap.get(clip.nodeId);
          return mapped ? [{ ...clip, nodeId: mapped }] : [];
        }),
      };
    }
    return copy;
  });

  const newEdges: NodeFlowDocument["edges"] = template.edges.flatMap((edge) => {
    const source = nodeIdMap.get(edge.source);
    const target = nodeIdMap.get(edge.target);
    if (!source || !target) return [];
    return [
      {
        id: crypto.randomUUID(),
        source,
        target,
        ...(edge.order !== undefined ? { order: edge.order } : {}),
      },
    ];
  });

  if (document.nodes.length + newNodes.length > MAX_DOCUMENT_NODES) throw documentTooLarge("nodes");
  if (document.edges.length + newEdges.length > MAX_DOCUMENT_EDGES) throw documentTooLarge("edges");
  if (document.runs.length + newRuns.length > MAX_DOCUMENT_RUNS) throw documentTooLarge("runs");

  const next = structuredClone(document);
  next.nodes.push(...newNodes);
  next.edges.push(...newEdges);
  // Run history keeps the previous array when the payload adds no runs: the undo stack treats a
  // run-array identity change as "runs changed" and would drop the step that just inserted nodes.
  if (newRuns.length > 0) next.runs.push(...newRuns);
  else next.runs = document.runs;
  return { document: next, nodeIds: newNodeIds };
}

function remapPromptParts(
  parts: readonly NodeFlowPromptPart[],
  nodeIdMap: ReadonlyMap<string, string>,
): NodeFlowPromptPart[] {
  const result: NodeFlowPromptPart[] = [];
  for (const part of parts) {
    if (part.type === "reference") {
      const mappedNodeId = nodeIdMap.get(part.nodeId);
      if (mappedNodeId) result.push({ type: "reference", nodeId: mappedNodeId });
      continue;
    }
    result.push(structuredClone(part));
  }
  return result;
}
