import {
  buildNodeFlowSubmission,
  compactNodeFlowRun,
  type GenerationTaskSummary,
  getDefaultGptImage2Dimensions,
  getNodeFlowRun,
  isNodeFlowConnectionTypeAllowed,
  isNodeFlowRunActive,
  MAX_NODE_FLOW_RESULT_BATCHES,
  NODE_FLOW_STACK_MIN_MEMBERS,
  type NodeFlowAudioDraft,
  type NodeFlowDocument,
  type NodeFlowImageDraft,
  type NodeFlowMedia,
  type NodeFlowNode,
  type NodeFlowRun,
  type NodeFlowRunRecord,
  type NodeFlowSubmission,
  type NodeFlowVideoDraft,
  nodeFlowDocumentSchema,
  nodeFlowRunMediaType,
  videoEditDuration,
} from "@repo/shared";
import { isBillingEnabled } from "@/lib/billing-mode";

export {
  getNodeFlowInputs,
  getNodeFlowRun,
  isNodeFlowConnectionTypeAllowed,
  isNodeFlowRunActive,
  type NodeFlowRunInput,
  type NodeFlowRunInputOptions,
  resolveNodeFlowRunInput,
} from "@repo/shared";

import { resolveNodeFlowErrorMessage } from "./generation-preparation-error";
import type { NodeFlowBatchResultMode } from "./node-flow-batch-result-preferences";
import { fitNodeFlowFormat, getNodeFlowNodeSize, getNodeFlowTextSize } from "./node-flow-node-size";

export { getNodeFlowNodeSize };

export const FLOW_IMAGE_MODEL = "gpt-image-2.5-flare";
export const FLOW_VIDEO_MODEL = "veo-3.1-fast-generate-preview";
export const FLOW_VIDEO_DURATION = 4;
export const FLOW_IMAGE_DIMENSIONS = getDefaultGptImage2Dimensions("16:9");
type NodeFlowTaskUpdate = Pick<
  GenerationTaskSummary,
  "id" | "projectId" | "status" | "results" | "errorMessage"
> & {
  /**
   * GN10: optional in the local update contract so pure state-transition fixtures written before
   * this field existed stay valid; every real `GenerationTaskSummary` carries it.
   */
  errorCode?: GenerationTaskSummary["errorCode"];
  stateVersion?: GenerationTaskSummary["stateVersion"];
};

export function createNodeFlowNode(
  type: NodeFlowNode["type"],
  position: NodeFlowNode["position"],
  options: {
    id?: string;
    title?: string;
    media?: NodeFlowMedia;
    prompt?: string;
    count?: 1 | 2 | 3 | 4;
    image?: NodeFlowImageDraft;
    video?: NodeFlowVideoDraft;
    audio?: NodeFlowAudioDraft;
    text?: string;
    size?: NodeFlowNode["size"];
  } = {},
): NodeFlowNode {
  const image = type === "image" ? options.image : undefined;
  const size =
    options.size ??
    (type === "text" ? getNodeFlowTextSize(options.text ?? options.prompt) : undefined);
  const node: NodeFlowNode = {
    id: options.id ?? crypto.randomUUID(),
    type,
    position,
    title: options.title ?? "",
    ...(options.text !== undefined && { text: options.text }),
    ...(size && { size }),
    ...(type === "playlist" && { playlist: { clips: [] } }),
    media: options.media ?? null,
    draft: {
      prompt: options.prompt ?? "",
      count: options.count ?? 1,
      ...(image && { image }),
      ...(type === "video" && options.video && { video: options.video }),
      ...(type === "audio" && options.audio && { audio: options.audio }),
    },
    origin: null,
  };
  return options.size ? node : fitNodeFlowFormat(node);
}

const NODE_FLOW_RUN_TERMINAL_STATUSES: ReadonlySet<NodeFlowRunRecord["status"]> = new Set([
  "succeeded",
  "failed",
  "cancelled",
]);

export function isNodeFlowNodeLocked(document: NodeFlowDocument, nodeId: string) {
  return document.runs.some((run) => run.nodeId === nodeId && isNodeFlowRunActive(run));
}

export function canConnectNodeFlow(
  document: NodeFlowDocument,
  { source, target }: { source: string | null; target: string | null },
) {
  const sourceNode = document.nodes.find((node) => node.id === source);
  const targetNode = document.nodes.find((node) => node.id === target);
  return !!(
    sourceNode &&
    targetNode &&
    source !== target &&
    isNodeFlowConnectionTypeAllowed(sourceNode.type, targetNode.type) &&
    !isNodeFlowNodeLocked(document, targetNode.id) &&
    !document.edges.some((edge) => edge.source === source && edge.target === target) &&
    document.edges.length < 400
  );
}

export function failNodeFlowSubmission(
  run: NodeFlowSubmission,
  rejected: boolean,
  recovering: boolean,
  error: string,
): NodeFlowRunRecord {
  // Rejecting a recovery request does not disprove acceptance of the original paid request.
  return compactNodeFlowRun({
    ...run,
    status: rejected && !recovering ? "failed" : "unknown",
    error,
  });
}

export function editIdleNodeFlow(
  document: NodeFlowDocument,
  update: (value: NodeFlowDocument) => NodeFlowDocument,
) {
  const next = update(document);
  if (next === document) return document;
  // Deletion and undo can remove/restore terminal records. Neither may mutate a live
  // submission, add one from history or rewrite the results of an existing take.
  if (next.runs !== document.runs) {
    if (
      JSON.stringify(next.runs.filter(isNodeFlowRunActive)) !==
      JSON.stringify(document.runs.filter(isNodeFlowRunActive))
    )
      return document;
    const previous = new Map(document.runs.map((run) => [run.id, run]));
    for (const run of next.runs) {
      const original = previous.get(run.id);
      if (original && original !== run && JSON.stringify(original) !== JSON.stringify(run))
        return document;
    }
  }
  for (const run of document.runs.filter(isNodeFlowRunActive)) {
    const owner = document.nodes.find((node) => node.id === run.nodeId);
    const changedOwner = next.nodes.find((node) => node.id === run.nodeId);
    // Geometry and title edits leave the running attempt's content and inputs frozen.
    if (
      !owner ||
      !changedOwner ||
      JSON.stringify({ ...owner, position: null, title: null, size: null }) !==
        JSON.stringify({ ...changedOwner, position: null, title: null, size: null }) ||
      JSON.stringify(document.edges.filter((edge) => edge.target === run.nodeId)) !==
        JSON.stringify(next.edges.filter((edge) => edge.target === run.nodeId))
    )
      return document;
  }
  const pruned = pruneNodeFlowRuns(next);
  assertNodeFlowCapacity(pruned);
  return pruned;
}

export function assertNodeFlowCapacity(document: NodeFlowDocument) {
  // The frozen submission itself can be larger than its compact terminal projection.
  if (
    document.runs.some(isNodeFlowRunActive) &&
    !nodeFlowDocumentSchema.safeParse(document).success
  )
    throw new Error("flowLimitReached");
  // Stack mode never needs its own reservation: `applyNodeFlowTask` falls back to keeping the extra
  // results in the owner's history whenever materializing them would overflow the document.
  let completed = document;
  for (const run of document.runs.filter(isNodeFlowRunActive)) {
    const count = run.request.kind === "image" ? (run.request.input.numberOfImages ?? 1) : 1;
    completed = applyNodeFlowTask(completed, run.id, {
      id: run.taskId ?? crypto.randomUUID(),
      projectId: run.request.input.projectId,
      status: "succeeded",
      errorMessage: null,
      results: Array.from({ length: count }, () => ({
        mediaId: crypto.randomUUID(),
        mediaType: nodeFlowRunMediaType(run),
        // Reserve the contract's maximum URL length before accepting more paid work or edits.
        url: "https://img.berryon.ai/".padEnd(4096, "x"),
        width: 4096,
        height: 4096,
      })),
    });
  }
  if (!nodeFlowDocumentSchema.safeParse(completed).success) throw new Error("flowLimitReached");
}

export function createNodeFlowRun(
  document: NodeFlowDocument,
  nodeId: string,
  projectId: string,
  id?: string,
): NodeFlowSubmission & NodeFlowRun {
  const run = createNodeFlowSubmission(document, nodeId, projectId, id);
  if (run.request.kind !== "image" && run.request.kind !== "video")
    throw new Error("unsupportedNodeType");
  return { ...run, request: run.request };
}

export function createNodeFlowSubmission(
  document: NodeFlowDocument,
  nodeId: string,
  projectId: string,
  id: string = crypto.randomUUID(),
): NodeFlowSubmission {
  const run = buildNodeFlowSubmission(document, nodeId, projectId, id, isBillingEnabled());
  assertNodeFlowCapacity(beginNodeFlowRun(document, run));
  return run;
}

const RESULT_GAP = 90;

function withResultMedia(node: NodeFlowNode, media: NodeFlowMedia): NodeFlowNode {
  if (!media.width || !media.height) return { ...node, media };
  const { size: _size, ...rest } = node;
  return { ...rest, media };
}

function addResultNode(
  document: NodeFlowDocument,
  owner: NodeFlowNode,
  media: NodeFlowMedia,
  origin: NonNullable<NodeFlowNode["origin"]>,
  frozenRun: NodeFlowSubmission,
  index: number,
): { document: NodeFlowDocument; nodeId: string | null } {
  if (document.nodes.some((node) => node.media?.id === media.id && node.id !== owner.id))
    return { document, nodeId: null };
  let id = `result-${media.id}`;
  if (document.nodes.some((node) => node.id === id)) {
    // Avoid colliding with a previously materialized legacy result card.
    id = `history-${media.id}`;
    let suffix = 1;
    while (document.nodes.some((node) => node.id === id)) id = `history-${media.id}-${suffix++}`;
  }
  const { inputs } = frozenRun;
  const draft = structuredClone(owner.draft);
  const textInputs = frozenRun.textInputs ?? [];
  const sources = [...inputs, ...textInputs];
  const intact = sources.every((input) => document.nodes.some((node) => node.id === input.nodeId));
  // The compiled prompt already contains upstream text. Restore either the editable
  // references or that compiled fallback, never both.
  if (intact && frozenRun.promptParts) draft.promptParts = structuredClone(frozenRun.promptParts);
  if (!intact) delete draft.promptParts;
  if (frozenRun.request.kind !== "image-edit" && (!textInputs.length || !draft.promptParts))
    draft.prompt = frozenRun.request.input.prompt;
  const connected = draft.promptParts ? sources : inputs;
  const {
    resultHistory: _history,
    resultPreview: _preview,
    size: savedSize,
    userResized: _resized,
    ...card
  } = owner;
  const shaped: NodeFlowNode = {
    ...card,
    ...(savedSize && !(media.width && media.height) && { size: savedSize }),
    draft,
    id,
    media,
    origin,
  };
  const size = getNodeFlowNodeSize(shaped);
  const node: NodeFlowNode = {
    ...shaped,
    position: {
      x: Math.min(1_000_000, owner.position.x + index * (size.width + RESULT_GAP)),
      y: Math.min(
        1_000_000,
        owner.position.y +
          getNodeFlowNodeSize({ ...shaped, media: owner.media }).height +
          RESULT_GAP,
      ),
    },
  };
  return {
    document: {
      ...document,
      nodes: [...document.nodes, node],
      edges: [
        ...document.edges,
        ...connected
          .filter((input) => document.nodes.some((item) => item.id === input.nodeId))
          .map((input, order) => ({
            id: crypto.randomUUID(),
            source: input.nodeId,
            target: id,
            order,
          })),
      ],
    },
    nodeId: id,
  };
}

export function beginNodeFlowRun(
  document: NodeFlowDocument,
  run: NodeFlowSubmission,
): NodeFlowDocument {
  const existing = document.runs.find((item) => item.id === run.id);
  if (existing) {
    const { promptParts: _promptParts, ...updated } = run;
    const recovered = {
      ...updated,
      ...(existing.promptParts !== undefined && { promptParts: existing.promptParts }),
    };
    return {
      ...document,
      runs: document.runs.map((item) => (item.id === run.id ? recovered : item)),
    };
  }
  const owner = document.nodes.find((node) => node.id === run.nodeId);
  let next = document;
  if (owner && owner.resultHistory === undefined) {
    const resultHistory: NonNullable<NodeFlowNode["resultHistory"]> = document.runs
      .filter(
        (item) => item.nodeId === owner.id && item.status === "succeeded" && item.results.length,
      )
      .map((item) => ({
        runId: item.id,
        mediaIds: [...new Set(item.results.map((result) => result.mediaId))],
      }));
    if (
      owner.media &&
      owner.origin &&
      !resultHistory.some((batch) => batch.runId === owner.origin!.runId)
    ) {
      const origin = owner.origin;
      const previous = document.runs.find((item) => item.id === origin.runId);
      if (
        previous?.results.some(
          (result) => result.mediaId === owner.media!.id && result.mediaType === owner.type,
        )
      ) {
        resultHistory.push({ runId: origin.runId, mediaIds: [owner.media.id] });
      }
    }
    next = {
      ...document,
      nodes: document.nodes.map((node) =>
        node.id === owner.id
          ? { ...node, resultHistory: resultHistory.slice(-MAX_NODE_FLOW_RESULT_BATCHES) }
          : node,
      ),
    };
  }
  if (owner?.resultPreview)
    next = {
      ...next,
      nodes: next.nodes.map((node) => {
        if (node.id !== owner.id) return node;
        const { resultPreview: _preview, ...committed } = node;
        return committed;
      }),
    };
  return pruneNodeFlowRuns({ ...next, runs: [...next.runs, run] });
}

/** The latest attempt drives status/retry. Older takes survive only while a card still uses them. */
export function pruneNodeFlowRuns(document: NodeFlowDocument): NodeFlowDocument {
  const referenced = new Set<string>();
  const owners = new Set(document.nodes.map((node) => node.id));
  for (const node of document.nodes) {
    if (node.origin) referenced.add(node.origin.runId);
    if (node.resultPreview) referenced.add(node.resultPreview.runId);
    for (const batch of node.resultHistory ?? []) referenced.add(batch.runId);
  }
  for (let i = document.runs.length - 1; i >= 0; --i) {
    const run = document.runs[i]!;
    if (owners.delete(run.nodeId) || isNodeFlowRunActive(run)) referenced.add(run.id);
  }
  const runs = document.runs.filter((run) => referenced.has(run.id));
  return runs.length === document.runs.length ? document : { ...document, runs };
}

// Keep in sync with `nodeFlowDocumentSchema` stacks.max(50).
const MAX_NODE_FLOW_STACKS = 50;

/**
 * Include the first result unless the owner already belongs to a group or stack.
 */
function stackNodeFlowBatchResultNodes(
  document: NodeFlowDocument,
  ownerId: string,
  extras: readonly string[],
): NodeFlowDocument {
  const occupied =
    document.groups?.some((group) => group.nodeIds.includes(ownerId)) ||
    document.stacks?.some((stack) => stack.nodeIds.includes(ownerId));
  const nodeIds = occupied ? extras : [ownerId, ...extras];
  if (nodeIds.length < NODE_FLOW_STACK_MIN_MEMBERS) return document;
  const stacks = document.stacks ?? [];
  if (stacks.length >= MAX_NODE_FLOW_STACKS) return document;
  const next = {
    ...document,
    stacks: [...stacks, { id: crypto.randomUUID(), nodeIds: [...nodeIds], collapsed: true }],
  };
  return nodeFlowDocumentSchema.safeParse(next).success ? next : document;
}

export interface NodeFlowApplyTaskOptions {
  /** OR12: organization for the extra result nodes of a multi-result run; defaults to tile. */
  batchResultMode?: NodeFlowBatchResultMode;
}

export function applyNodeFlowTask(
  document: NodeFlowDocument,
  runId: string,
  task: NodeFlowTaskUpdate,
  options: NodeFlowApplyTaskOptions = {},
): NodeFlowDocument {
  const run = document.runs.find((item) => item.id === runId);
  if (
    !isNodeFlowRunActive(run) ||
    task.projectId !== run.request.input.projectId ||
    (run.taskId !== null && run.taskId !== task.id)
  )
    return document;
  if (
    typeof task.stateVersion === "number" &&
    typeof run.stateVersion === "number" &&
    task.stateVersion < run.stateVersion
  )
    return document;
  const status: NodeFlowRunRecord["status"] =
    task.status === "awaiting_submission" ? "queued" : task.status;
  // A server task update is authoritative for both failure fields. A terminal status also
  // resolves a persisted GN11 cancel marker; an in-flight status keeps it so a reload keeps
  // showing "cancelling" until the server reports the final state.
  const { cancelRequestedAt, errorCode: _previousErrorCode, ...settled } = run;
  const nextRun = compactNodeFlowRun({
    ...settled,
    taskId: task.id,
    status,
    results: task.results ?? [],
    error: status === "failed" ? resolveNodeFlowErrorMessage(task.errorCode) : null,
    ...(typeof task.stateVersion === "number" && { stateVersion: task.stateVersion }),
    ...(typeof task.errorCode === "string" && { errorCode: task.errorCode }),
    ...(!NODE_FLOW_RUN_TERMINAL_STATUSES.has(status) &&
      cancelRequestedAt !== undefined && { cancelRequestedAt }),
  });
  if (JSON.stringify(nextRun) === JSON.stringify(run)) return document;
  let next = {
    ...document,
    runs: document.runs.map((item) => (item.id === runId ? nextRun : item)),
  };
  const owner = next.nodes.find((node) => node.id === run.nodeId);
  if (!owner || nextRun.status !== "succeeded" || getNodeFlowRun(next, owner.id)?.id !== runId)
    return next;
  const videoDuration =
    run.request.kind === "video"
      ? { duration: run.request.input.duration }
      : run.request.kind === "video-edit"
        ? { duration: videoEditDuration(run.request.input) }
        : {};
  const results = nextRun.results.filter((result) => result.mediaType === owner.type);
  const { resultPreview: _preview, userResized: _userResized, ...committedOwner } = owner;
  if (owner.resultHistory !== undefined) {
    const first = results[0];
    if (!first) return next;
    const resultHistory = owner.resultHistory.some((batch) => batch.runId === runId)
      ? owner.resultHistory
      : [
          ...owner.resultHistory,
          { runId, mediaIds: [...new Set(results.map((result) => result.mediaId))] },
        ].slice(-MAX_NODE_FLOW_RESULT_BATCHES);
    next = {
      ...next,
      nodes: next.nodes.map((node) =>
        node.id === owner.id
          ? {
              ...withResultMedia(committedOwner, {
                id: first.mediaId,
                url: first.url,
                ...videoDuration,
                ...(first.width !== undefined && { width: first.width }),
                ...(first.height !== undefined && { height: first.height }),
              }),
              origin: { runId, mediaId: first.mediaId },
              resultHistory,
            }
          : node,
      ),
    };
    next = pruneNodeFlowRuns(next);
    if (options.batchResultMode === "stack" && results.length > 1) {
      // Extra cards are a convenience on top of the saved history: when they would overflow the
      // document (node/edge/size caps) the results stay reachable through the history instead of
      // producing a document the schema rejects, which would make every later save fail.
      let candidate = next;
      const batchNodeIds: string[] = [];
      for (const [index, result] of results.slice(1).entries()) {
        const media: NodeFlowMedia = {
          id: result.mediaId,
          url: result.url,
          ...(result.width !== undefined && { width: result.width }),
          ...(result.height !== undefined && { height: result.height }),
        };
        const added = addResultNode(
          candidate,
          owner,
          media,
          { runId, mediaId: result.mediaId },
          run,
          index,
        );
        candidate = added.document;
        if (added.nodeId) batchNodeIds.push(added.nodeId);
      }
      candidate = stackNodeFlowBatchResultNodes(candidate, owner.id, batchNodeIds);
      if (nodeFlowDocumentSchema.safeParse(candidate).success) next = candidate;
    }
    return next;
  }
  const batchNodeIds: string[] = [];
  for (const [index, result] of results.entries()) {
    const media: NodeFlowMedia = {
      id: result.mediaId,
      url: result.url,
      ...videoDuration,
      ...(result.width !== undefined && { width: result.width }),
      ...(result.height !== undefined && { height: result.height }),
    };
    const origin = { runId, mediaId: result.mediaId };
    if (index === 0) {
      next = {
        ...next,
        nodes: next.nodes.map((node) =>
          node.id === owner.id ? { ...withResultMedia(committedOwner, media), origin } : node,
        ),
      };
    } else {
      const added = addResultNode(next, owner, media, origin, run, index - 1);
      next = added.document;
      if (added.nodeId) batchNodeIds.push(added.nodeId);
    }
  }
  if (options.batchResultMode === "stack")
    next = stackNodeFlowBatchResultNodes(next, owner.id, batchNodeIds);
  return next;
}

export function restoreNodeFlowDocument(document: NodeFlowDocument): NodeFlowDocument {
  if (!document.runs.some((run) => run.status === "submitting")) return document;
  return {
    ...document,
    runs: document.runs.map((run) =>
      run.status === "submitting" ? { ...run, status: run.taskId ? "queued" : "unknown" } : run,
    ),
  };
}
