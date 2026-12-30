import type { NodeFlowDocument, NodeFlowNode, NodeFlowSubmission } from "../schemas/node-flow";
import { resolveNodeFlowAudioRequest } from "./node-flow-audio";
import {
  getNodeFlowRun,
  isNodeFlowRunActive,
  nodeFlowAngleRequest,
  resolveNodeFlowImageGeneration,
  resolveNodeFlowRunInput,
} from "./node-flow-input";
import { getNodeFlowReferences, projectNodeFlowPrompt } from "./node-flow-references";
import {
  DEFAULT_NODE_FLOW_VIDEO_SETTINGS,
  quoteNodeFlowVideo,
  resolveNodeFlowVideoGeneration,
} from "./node-flow-video-settings";
import { quoteFixedOperationMicroUsd, quoteImageMicroUsd } from "./quote";
export function quoteNodeFlowRequest(
  request: NodeFlowSubmission["request"],
  billingEnabled = true,
) {
  if (!billingEnabled) return 0;
  if (request.kind === "image-edit" && request.operation === "angle")
    return quoteFixedOperationMicroUsd("image-angle").microUsd;
  if (request.kind === "image-edit" || request.kind === "video-edit")
    return request.approvedMicroUsd;
  if (request.kind === "video") return quoteNodeFlowVideo(request.input);
  const input = request.input;
  return quoteImageMicroUsd({
    ...input,
    modelId: input.model,
    referenceImageCount: input.referenceImages?.length ?? 0,
  }).microUsd;
}

export function previewNodeFlowRequest(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  useFrozenRequest = false,
  billingEnabled = true,
) {
  if (node.type === "audio") {
    const { input, microUsd } = resolveNodeFlowAudioRequest(document, node, billingEnabled);
    return { signature: JSON.stringify(input), microUsd };
  }
  const run = getNodeFlowRun(document, node.id);
  if (run?.status === "unknown" || (useFrozenRequest && isNodeFlowRunActive(run))) {
    return {
      signature: JSON.stringify(run.request),
      videoInput: run.request.kind === "video" ? run.request.input : undefined,
      microUsd: quoteNodeFlowRequest(run.request, billingEnabled),
      numberOfImages: run.request.kind === "image" ? run.request.input.numberOfImages : undefined,
    };
  }
  const refs = getNodeFlowReferences(document, node.id);
  const sources = refs.map((ref) => ref.nodeId);
  const angle = nodeFlowAngleRequest(document, node);
  if (angle)
    return {
      signature: JSON.stringify([sources, angle.input, refs[0]?.media?.url]),
      microUsd: quoteNodeFlowRequest(angle, billingEnabled),
      numberOfImages: 1,
    };
  if (node.type === "image") {
    const { prompt, referenceImages } = projectNodeFlowPrompt(node.draft, refs, {
      checkLength: false,
    });
    const { input, microUsd } = resolveNodeFlowImageGeneration(
      node,
      referenceImages.length,
      billingEnabled,
    );
    return {
      signature: JSON.stringify([sources, prompt.trim(), input, referenceImages]),
      microUsd,
      numberOfImages: input.numberOfImages,
    };
  }
  const { inputs, assetReferences, prompt } = resolveNodeFlowRunInput(document, node.id);
  const { input } = resolveNodeFlowVideoGeneration(node, inputs, {
    assetReferenceUrls: assetReferences.map((item) => item.media.url),
  });
  return {
    signature: JSON.stringify([sources, prompt.trim(), input]),
    videoInput: input,
    microUsd: billingEnabled ? quoteNodeFlowVideo(input) : 0,
  };
}

export type NodeFlowGroupExecutionReason =
  | "empty"
  | "emptyPrompt"
  | "promptTooLong"
  | "unsupportedInputType"
  | "missingReference"
  | "nodeRunning"
  | "otherNodeRunning"
  | "nodeUnknown"
  | "cycle"
  | "nothingToRun"
  | "modelRetired"
  | "unknownCost"
  | "insufficientBalance";

export type NodeFlowGroupExecutionRunStatus =
  | "idle"
  | "active"
  | "succeeded"
  | "failed"
  | "unknown";

export interface NodeFlowExecutionTarget {
  id: string;
  title: string;
  nodeIds: readonly string[];
  regenerate?: Readonly<Record<string, string | null>>;
  audio?: boolean;
}

export interface NodeFlowGroupExecutionStep {
  nodeId: string;
  title: string;
  type: NodeFlowNode["type"];

  microUsd: number | null;
  signature: string | null;
  localMicroUsd?: number;
  requoteRunId?: string;
  sourceIds: string[];
  pendingSourceIds: string[];

  runStatus: NodeFlowGroupExecutionRunStatus;

  upstreamNodeIds: string[];
}

export interface NodeFlowGroupExecutionPlan {
  groupId: string;
  title: string;
  steps: NodeFlowGroupExecutionStep[];

  totalMicroUsd: number | null;
  work?: { images: number; videos: number; seconds: number };
  reasons: NodeFlowGroupExecutionReason[];
  canRun: boolean;
}

export interface NodeFlowRequote {
  runId?: string;
  signature: string;
  microUsd: number;
  previousMicroUsd?: number;
  localMicroUsd?: number;
}

export type NodeFlowRequotes = ReadonlyMap<string, NodeFlowRequote>;

export interface NodeFlowGroupExecutionOptions {
  requotes?: NodeFlowRequotes;
  availableMicroUsd?: number;
  billingEnabled?: boolean;

  retryNodeId?: string;

  retryNodeIds?: readonly string[];

  ownedActiveNodeIds?: ReadonlySet<string>;
}

function isGeneratingNode(node: NodeFlowNode, target?: NodeFlowExecutionTarget): boolean {
  if (node.type === "audio") return !!target?.audio && !!node.draft.audio;
  return node.type === "image" || node.type === "video";
}

export function getNodeFlowBaseline(document: NodeFlowDocument, nodeId: string): string | null {
  const node = document.nodes.find((item) => item.id === nodeId);
  if (node?.type === "audio") return node.media?.id ?? null;
  return getNodeFlowRun(document, nodeId)?.id ?? null;
}

function isGroupNodeDone(node: NodeFlowNode, runStatus: NodeFlowGroupExecutionRunStatus): boolean {
  return !!node.media && (runStatus === "succeeded" || runStatus === "idle");
}

export function isNodeFlowGroupExecutionNodeDone(
  document: NodeFlowDocument,
  nodeId: string,
  target?: NodeFlowExecutionTarget,
): boolean {
  if (awaitsRegeneration(document, nodeId, target)) return false;
  const node = document.nodes.find((item) => item.id === nodeId);
  if (!node || !isGeneratingNode(node, target)) return false;
  return isGroupNodeDone(node, readNodeFlowGroupExecutionRunStatus(document, nodeId));
}

function awaitsRegeneration(
  document: NodeFlowDocument,
  nodeId: string,
  target?: NodeFlowExecutionTarget,
): boolean {
  const baseline = target?.regenerate?.[nodeId];
  return baseline !== undefined && getNodeFlowBaseline(document, nodeId) === baseline;
}

const REASON_ORDER: readonly NodeFlowGroupExecutionReason[] = [
  "empty",
  "emptyPrompt",
  "promptTooLong",
  "unsupportedInputType",
  "missingReference",
  "nodeRunning",
  "otherNodeRunning",
  "nodeUnknown",
  "cycle",
  "nothingToRun",
  "modelRetired",
  "unknownCost",
  "insufficientBalance",
];

const RUN_INPUT_REASON: Record<string, NodeFlowGroupExecutionReason> = {
  unsupportedNodeType: "unsupportedInputType",
  unsupportedInputType: "unsupportedInputType",
  missingReference: "missingReference",
  missingPrompt: "emptyPrompt",
  promptTooLong: "promptTooLong",
  videoTextHasInputs: "unsupportedInputType",
  missingVideoInput: "missingReference",
  videoNeedsStartEnd: "missingReference",
  videoReferenceLimit: "missingReference",

  videoTooManyFrames: "unsupportedInputType",
  videoUnsupportedMediaRef: "unsupportedInputType",
  museReferenceLimit: "missingReference",
  museInvalidVideoDuration: "unsupportedInputType",
  videoInvalidClipDuration: "unsupportedInputType",
  modelRetired: "modelRetired",
  invalidVideoParameters: "unknownCost",
};

export function planNodeFlowGroupExecution(
  document: NodeFlowDocument,
  source: string | NodeFlowExecutionTarget,
  options: NodeFlowGroupExecutionOptions = {},
): NodeFlowGroupExecutionPlan | null {
  const group: NodeFlowExecutionTarget | undefined =
    typeof source === "string"
      ? (document.groups ?? []).find((item) => item.id === source)
      : source;
  if (!group) return null;

  const nodesById = new Map(document.nodes.map((node) => [node.id, node]));
  const members: NodeFlowNode[] = [];
  const seen = new Set<string>();
  for (const nodeId of group.nodeIds) {
    if (seen.has(nodeId)) continue;
    const node = nodesById.get(nodeId);
    if (!node) continue;
    seen.add(nodeId);
    members.push(node);
  }

  const { orderedIds, cycle } = orderGroupMembers(document, members);
  const orderIndex = new Map(orderedIds.map((nodeId, index) => [nodeId, index]));

  const runStatusByNode = new Map<string, NodeFlowGroupExecutionRunStatus>();
  const doneIds = new Set<string>();
  for (const node of members) {
    const lifecycleStatus = readNodeFlowGroupExecutionRunStatus(document, node.id);
    if (
      isGeneratingNode(node, group) &&
      isGroupNodeDone(node, lifecycleStatus) &&
      !awaitsRegeneration(document, node.id, group)
    ) {
      doneIds.add(node.id);
      runStatusByNode.set(node.id, "succeeded");
    } else {
      runStatusByNode.set(node.id, lifecycleStatus === "succeeded" ? "idle" : lifecycleStatus);
    }
  }

  const retryIds = new Set(options.retryNodeIds ?? []);
  if (options.retryNodeId) retryIds.add(options.retryNodeId);
  const executable = members.filter((node) => isGeneratingNode(node, group));
  const pending = executable.filter((node) => !doneIds.has(node.id) || retryIds.has(node.id));
  const pendingIds = new Set(pending.map((node) => node.id));
  const projected = projectPendingMedia(document, pendingIds);
  const work = options.billingEnabled === false ? { images: 0, videos: 0, seconds: 0 } : undefined;
  const upstreamByNode = collectGeneratingUpstreams(document, members);

  const steps: NodeFlowGroupExecutionStep[] = orderedIds.flatMap((nodeId) => {
    const node = nodesById.get(nodeId) as NodeFlowNode;
    if (!isGeneratingNode(node, group)) return [];
    const sourceIds = document.edges
      .filter((edge) => edge.target === nodeId)
      .map((edge) => edge.source);
    const quote = previewNodeFlowGroupStep(projected, node, false, options.billingEnabled);
    if (work && quote && pendingIds.has(nodeId)) {
      if (node.type === "image") work.images += quote.numberOfImages ?? 1;
      else if (node.type === "video") {
        work.videos++;
        work.seconds += quote.videoInput?.duration ?? 0;
      }
    }
    const updated = work ? undefined : options.requotes?.get(nodeId);
    const requoted =
      updated &&
      updated.signature === quote?.signature &&
      (updated.localMicroUsd === undefined || updated.localMicroUsd === quote.microUsd) &&
      (!updated.runId || getNodeFlowRun(document, nodeId)?.id === updated.runId);

    return [
      {
        nodeId: node.id,
        title: node.title,
        type: node.type,
        microUsd: requoted ? updated.microUsd : (quote?.microUsd ?? null),
        ...(requoted && { localMicroUsd: quote.microUsd, requoteRunId: updated.runId }),
        signature: quote?.signature ?? null,
        sourceIds,
        pendingSourceIds: sourceIds.filter((id) => pendingIds.has(id)),
        runStatus: runStatusByNode.get(node.id) ?? "idle",
        upstreamNodeIds: upstreamByNode.get(node.id) ?? [],
      },
    ];
  });

  const totalMicroUsd = steps.reduce<number | null>(
    (total, step) =>
      !pendingIds.has(step.nodeId)
        ? total
        : total === null || step.microUsd === null
          ? null
          : total + step.microUsd,
    0,
  );

  const reasons: NodeFlowGroupExecutionReason[] = [];
  const addReason = (reason: NodeFlowGroupExecutionReason) => {
    if (!reasons.includes(reason)) reasons.push(reason);
  };

  if (steps.length === 0) addReason("empty");

  if (!cycle) {
    const pendingSources = new Set(pending.map((node) => node.id));
    const inputIssues = new Set<NodeFlowGroupExecutionReason>();
    const invalidInputs = new Set<string>();
    for (const node of pending) {
      const availableSources = new Set(
        [...pendingSources].filter(
          (sourceId) => (orderIndex.get(sourceId) ?? -1) < (orderIndex.get(node.id) ?? -1),
        ),
      );
      const issue = readRunInputIssue(document, node, availableSources);
      if (issue) {
        inputIssues.add(issue);
        invalidInputs.add(node.id);
      }
    }
    if (
      steps.some(
        (step) =>
          pendingIds.has(step.nodeId) && step.microUsd === null && !invalidInputs.has(step.nodeId),
      )
    )
      inputIssues.add("unknownCost");
    for (const reason of REASON_ORDER) {
      if (inputIssues.has(reason)) addReason(reason);
    }
  }

  if (steps.some((step) => step.runStatus === "active")) addReason("nodeRunning");
  const groupNodeIds = new Set(group.nodeIds);
  const ownedActive = options.ownedActiveNodeIds;
  if (
    document.runs.some(
      (run) =>
        !groupNodeIds.has(run.nodeId) && !ownedActive?.has(run.nodeId) && isNodeFlowRunActive(run),
    )
  ) {
    addReason("otherNodeRunning");
  }

  if (steps.some((step) => step.runStatus === "unknown" && !retryIds.has(step.nodeId)))
    addReason("nodeUnknown");
  if (cycle) addReason("cycle");
  if (executable.length > 0 && pending.length === 0) addReason("nothingToRun");
  const billingEnabled = options.billingEnabled ?? true;

  const availableMicroUsd = options.availableMicroUsd;
  if (
    billingEnabled &&
    availableMicroUsd !== undefined &&
    Number.isFinite(availableMicroUsd) &&
    totalMicroUsd !== null &&
    totalMicroUsd > availableMicroUsd
  ) {
    addReason("insufficientBalance");
  }

  return {
    groupId: group.id,
    title: group.title,
    steps,
    totalMicroUsd,
    ...(work && { work }),
    reasons,
    canRun: reasons.length === 0 && steps.length > 0,
  };
}

export function collectNodeFlowGroupExecutionRecoveryNodeIds(
  plan: NodeFlowGroupExecutionPlan,
  extraNodeIds: readonly string[] = [],
): string[] {
  const extra = new Set(extraNodeIds);
  return plan.steps
    .filter(
      (step) =>
        step.runStatus === "failed" ||
        step.runStatus === "unknown" ||
        (extra.has(step.nodeId) && step.runStatus !== "succeeded" && step.runStatus !== "active"),
    )
    .map((step) => step.nodeId);
}

export function readNodeFlowGroupExecutionRunStatus(
  document: NodeFlowDocument,
  nodeId: string,
): NodeFlowGroupExecutionRunStatus {
  const run = getNodeFlowRun(document, nodeId);
  if (!run) return "idle";
  if (run.status === "unknown") return "unknown";
  if (isNodeFlowRunActive(run)) return "active";
  return run.status === "succeeded" && run.results.length > 0 ? "succeeded" : "failed";
}

function collectGeneratingUpstreams(
  document: NodeFlowDocument,
  members: readonly NodeFlowNode[],
): Map<string, string[]> {
  const memberById = new Map(members.map((node) => [node.id, node]));
  const sourcesByTarget = new Map<string, string[]>();
  for (const edge of document.edges) {
    if (!memberById.has(edge.source) || !memberById.has(edge.target)) continue;
    const list = sourcesByTarget.get(edge.target) ?? [];
    list.push(edge.source);
    sourcesByTarget.set(edge.target, list);
  }
  const result = new Map<string, string[]>();
  for (const node of members) {
    if (!isGeneratingNode(node)) continue;
    const found = new Set<string>();
    const visited = new Set<string>([node.id]);
    const stack = [...(sourcesByTarget.get(node.id) ?? [])];
    while (stack.length > 0) {
      const sourceId = stack.pop() as string;
      if (visited.has(sourceId)) continue;
      visited.add(sourceId);
      const source = memberById.get(sourceId);
      if (!source) continue;
      if (isGeneratingNode(source)) found.add(sourceId);
      else stack.push(...(sourcesByTarget.get(sourceId) ?? []));
    }
    result.set(
      node.id,
      members.filter((member) => found.has(member.id)).map((member) => member.id),
    );
  }
  return result;
}

function readRunInputIssue(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  pendingMediaSourceIds: ReadonlySet<string>,
): NodeFlowGroupExecutionReason | null {
  try {
    if (node.type === "audio") resolveNodeFlowAudioRequest(document, node);
    else resolveNodeFlowRunInput(document, node.id, { pendingMediaSourceIds });
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return RUN_INPUT_REASON[message] ?? "unknownCost";
  }
}

function orderGroupMembers(
  document: NodeFlowDocument,
  members: readonly NodeFlowNode[],
): { orderedIds: string[]; cycle: boolean } {
  const memberIds = new Set(members.map((node) => node.id));
  const indexById = new Map(members.map((node, index) => [node.id, index]));
  const outgoing = new Map<string, string[]>();
  const indegree = new Map<string, number>();
  for (const node of members) {
    outgoing.set(node.id, []);
    indegree.set(node.id, 0);
  }
  for (const edge of document.edges) {
    if (!memberIds.has(edge.source) || !memberIds.has(edge.target)) continue;
    outgoing.get(edge.source)?.push(edge.target);
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
  }

  const available = new Set(
    members.filter((node) => (indegree.get(node.id) ?? 0) === 0).map((node) => node.id),
  );
  const orderedIds: string[] = [];
  while (available.size > 0) {
    let nextId: string | null = null;
    for (const node of members) {
      if (available.has(node.id)) {
        nextId = node.id;
        break;
      }
    }
    if (!nextId) break;
    available.delete(nextId);
    orderedIds.push(nextId);
    for (const targetId of outgoing.get(nextId) ?? []) {
      const remaining = (indegree.get(targetId) ?? 0) - 1;
      indegree.set(targetId, remaining);
      if (remaining === 0) available.add(targetId);
    }
  }
  if (orderedIds.length !== members.length) {
    return {
      orderedIds: [...members]
        .sort((left, right) => (indexById.get(left.id) ?? 0) - (indexById.get(right.id) ?? 0))
        .map((node) => node.id),
      cycle: true,
    };
  }
  return { orderedIds, cycle: false };
}

function projectPendingMedia(
  document: NodeFlowDocument,
  pendingIds: ReadonlySet<string>,
  dispatched = false,
): NodeFlowDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) => {
      if (!pendingIds.has(node.id)) return node;
      const run = getNodeFlowRun(document, node.id);
      if (
        dispatched &&
        (!node.media || run?.status !== "succeeded" || run.results[0]?.url !== node.media.url)
      )
        return node;
      const duration =
        node.type !== "video"
          ? undefined
          : dispatched
            ? node.media?.duration
            : run?.status === "unknown" && run.request.kind === "video"
              ? run.request.input.duration
              : (node.draft.video?.duration ?? DEFAULT_NODE_FLOW_VIDEO_SETTINGS.duration);
      return {
        ...node,
        media: {
          id: node.id,
          url: `https://pending.invalid/${encodeURIComponent(node.id)}`,
          duration,
        },
      };
    }),
  };
}

export function previewNodeFlowGroupStep(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  recovering = false,
  billingEnabled = true,
) {
  try {
    return previewNodeFlowRequest(document, node, recovering, billingEnabled);
  } catch {
    return null;
  }
}

export function checkNodeFlowGroupStep(
  document: NodeFlowDocument,
  step: NodeFlowGroupExecutionStep,
  billingEnabled = true,
  target?: NodeFlowExecutionTarget,
): "missing" | "changed" | null {
  const node = document.nodes.find((item) => item.id === step.nodeId);
  if (
    !node ||
    [...step.sourceIds, ...step.upstreamNodeIds].some(
      (id) => !document.nodes.some((item) => item.id === id),
    )
  )
    return "missing";
  if (step.runStatus === "succeeded")
    return isNodeFlowGroupExecutionNodeDone(document, node.id, target) ? null : "changed";
  const live = previewNodeFlowGroupStep(
    document,
    node,
    step.runStatus === "unknown",
    billingEnabled,
  );
  const projected = step.pendingSourceIds.length
    ? previewNodeFlowGroupStep(
        projectPendingMedia(document, new Set(step.pendingSourceIds), true),
        node,
        step.runStatus === "unknown",
        billingEnabled,
      )
    : live;
  return !live ||
    (billingEnabled && live.microUsd !== (step.localMicroUsd ?? step.microUsd)) ||
    projected?.signature !== step.signature
    ? "changed"
    : null;
}
