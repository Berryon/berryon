import type { NodeFlowDocument, NodeFlowNode } from "@repo/shared";
import { getNodeFlowRun, isNodeFlowRunActive, resolveNodeFlowRunInput } from "./node-flow";
import { previewNodeFlowRequest } from "./node-flow-quote";
import { getNodeFlowRunLifecycle } from "./node-flow-run-lifecycle";
import { DEFAULT_NODE_FLOW_VIDEO_SETTINGS } from "./node-flow-video-settings";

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
}

export interface NodeFlowGroupExecutionStep {
  nodeId: string;
  title: string;
  type: NodeFlowNode["type"];
  /** List price in micro-USD; null when the node cannot be priced. */
  microUsd: number | null;
  signature: string | null;
  localMicroUsd?: number;
  requoteRunId?: string;
  sourceIds: string[];
  pendingSourceIds: string[];
  /**
   * Effective status: "succeeded" only while the node currently holds result media, so a node
   * whose media was cleared reads as "idle" even if its run history says it succeeded.
   */
  runStatus: NodeFlowGroupExecutionRunStatus;
  /**
   * In-group generating nodes (image/video) this node waits for, following in-group edges through
   * any non-generating member (text/audio/...) in between. Non-generating upstreams are context
   * that is already available, so they never delay a step.
   */
  upstreamNodeIds: string[];
}

export interface NodeFlowGroupExecutionPlan {
  groupId: string;
  title: string;
  steps: NodeFlowGroupExecutionStep[];
  /** Cost this confirmed run will actually spend, i.e. the pending members only. */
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
  /** When retrying one failed/unknown step, relax only that node's failure/unknown blocker. */
  retryNodeId?: string;
  /** Same relaxation for every step of a failed parallel run that the user retries together. */
  retryNodeIds?: readonly string[];
  /**
   * Nodes owned by a group run that is already in flight (this or another group). Their active
   * runs must not count as "another node is running" so several groups can run side by side.
   */
  ownedActiveNodeIds?: ReadonlySet<string>;
}

function isGeneratingNode(node: NodeFlowNode): boolean {
  return node.type === "image" || node.type === "video";
}

/**
 * A generating member is done only while it currently holds result media and its newest run did not
 * fail/stall. Run history alone is not enough: clearing a node's media must make it run again.
 * An idle node that already has media (an upload) has nothing to generate either.
 */
function isGroupNodeDone(node: NodeFlowNode, runStatus: NodeFlowGroupExecutionRunStatus): boolean {
  return !!node.media && (runStatus === "succeeded" || runStatus === "idle");
}

/** Live "does this node still need to run" check shared with the runner's skip decision. */
export function isNodeFlowGroupExecutionNodeDone(
  document: NodeFlowDocument,
  nodeId: string,
  target?: NodeFlowExecutionTarget,
): boolean {
  if (awaitsRegeneration(document, nodeId, target)) return false;
  const node = document.nodes.find((item) => item.id === nodeId);
  if (!node || !isGeneratingNode(node)) return false;
  return isGroupNodeDone(node, readNodeFlowGroupExecutionRunStatus(document, nodeId));
}

function awaitsRegeneration(
  document: NodeFlowDocument,
  nodeId: string,
  target?: NodeFlowExecutionTarget,
): boolean {
  const baseline = target?.regenerate?.[nodeId];
  return baseline !== undefined && (getNodeFlowRun(document, nodeId)?.id ?? null) === baseline;
}

/** Reason order is stable so the preflight always lists blockers in the same priority. */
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
  "unknownCost",
  "insufficientBalance",
];

/** Maps the shared run-input validator's reason keys onto preflight reasons. */
const RUN_INPUT_REASON: Record<string, NodeFlowGroupExecutionReason> = {
  // Only image/video members reach the validator, so this is purely defensive.
  unsupportedNodeType: "unsupportedInputType",
  unsupportedInputType: "unsupportedInputType",
  missingReference: "missingReference",
  missingPrompt: "emptyPrompt",
  promptTooLong: "promptTooLong",
  videoTextHasInputs: "unsupportedInputType",
  missingVideoInput: "missingReference",
  videoNeedsStartEnd: "missingReference",
  videoReferenceLimit: "missingReference",
  // VI04: more than two start-end frames is an unsupported input arrangement, not a missing
  // reference. Keep mapping it onto the existing `unsupportedInputType` reason: the dialog copy
  // path (`REASON_KEYS` in group-execution-dialog.tsx + locales) is outside this lib change, and
  // its generic "unsupported input type" message is the closest truthful blocker. Without this
  // entry the resolver key would fall through to `unknownCost` and mislabel a content error.
  videoTooManyFrames: "unsupportedInputType",
  videoUnsupportedMediaRef: "unsupportedInputType",
  museReferenceLimit: "missingReference",
  museInvalidVideoDuration: "unsupportedInputType",
  videoInvalidClipDuration: "unsupportedInputType",
  invalidVideoParameters: "unknownCost",
};

/**
 * Read-only preflight orders dependencies first, using group order for ties. It skips
 * completed members when pricing or checking blockers. The paid-path input validator allows
 * pending upstream media to arrive during the run. Skips invalid or duplicate IDs. Missing group returns null.
 */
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
      isGeneratingNode(node) &&
      isGroupNodeDone(node, lifecycleStatus) &&
      !awaitsRegeneration(document, node.id, group)
    ) {
      doneIds.add(node.id);
      runStatusByNode.set(node.id, "succeeded");
    } else {
      // A "succeeded" run whose media is gone no longer counts: it has to run again.
      runStatusByNode.set(node.id, lifecycleStatus === "succeeded" ? "idle" : lifecycleStatus);
    }
  }

  const retryIds = new Set(options.retryNodeIds ?? []);
  if (options.retryNodeId) retryIds.add(options.retryNodeId);
  const executable = members.filter(isGeneratingNode);
  const pending = executable.filter((node) => !doneIds.has(node.id) || retryIds.has(node.id));
  const pendingIds = new Set(pending.map((node) => node.id));
  const projected = projectPendingMedia(document, pendingIds);
  const work = options.billingEnabled === false ? { images: 0, videos: 0, seconds: 0 } : undefined;
  const upstreamByNode = collectGeneratingUpstreams(document, members);
  // Non-generating members (text/audio/playlist...) are context, not work: the plan only lists the
  // nodes that can actually run, still ordered by the full in-group dependency topology.
  const steps: NodeFlowGroupExecutionStep[] = orderedIds.flatMap((nodeId) => {
    const node = nodesById.get(nodeId) as NodeFlowNode;
    if (!isGeneratingNode(node)) return [];
    const sourceIds = document.edges
      .filter((edge) => edge.target === nodeId)
      .map((edge) => edge.source);
    const quote = previewNodeFlowGroupStep(projected, node, false);
    if (work && quote && pendingIds.has(nodeId)) {
      if (node.type === "image") work.images += quote.numberOfImages ?? 1;
      else {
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

  // Only refuse a group that has nothing generating at all; text/audio members are just skipped.
  if (steps.length === 0) addReason("empty");

  // A cycle already blocks the run and its fallback order cannot describe media production, so the
  // input checks would only add misleading noise on top of the cycle reason.
  if (!cycle) {
    const pendingSources = new Set(pending.map((node) => node.id));
    const inputIssues = new Set<NodeFlowGroupExecutionReason>();
    const invalidInputs = new Set<string>();
    for (const node of pending) {
      // Only producers scheduled before this node will have media when it runs.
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
  // An unknown submission may already own a paid task; block normal start, allow explicit retry on that node.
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

/**
 * Retries failed and unconfirmed steps plus any explicitly named step still in the plan.
 * Unknown submissions reuse the frozen request and idempotency key, avoiding duplicate charges
 * and letting the group recover without manual retries of individual nodes.
 */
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

/** Maps the newest run lifecycle onto the preflight/runner status vocabulary (0-result succeeded = failed). */
export function readNodeFlowGroupExecutionRunStatus(
  document: NodeFlowDocument,
  nodeId: string,
): NodeFlowGroupExecutionRunStatus {
  const lifecycle = getNodeFlowRunLifecycle(document, nodeId);
  switch (lifecycle.kind) {
    case "idle":
      return "idle";
    case "unknown":
      return "unknown";
    case "submitting":
    case "queued":
    case "running":
    case "cancelling":
      return "active";
    case "succeeded":
    case "partial":
      return "succeeded";
    case "failed":
    case "cancelled":
      return "failed";
  }
}

/**
 * For each generating member, the generating members it must wait for. Non-generating members are
 * traversed (a text node between two images does not break the dependency) but never listed.
 */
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
    resolveNodeFlowRunInput(document, node.id, { pendingMediaSourceIds });
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return RUN_INPUT_REASON[message] ?? "unknownCost";
  }
}

/**
 * Stable Kahn topological order over intra-group edges. "Same layer" follows the group's member
 * order because the ready node with the smallest member index is always picked next. A cycle falls
 * back to the raw member order so the preflight can still list every participant.
 */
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
    // Every node sits on/after a cycle; list participants by the group's member order.
    return {
      orderedIds: [...members]
        .sort((left, right) => (indexById.get(left.id) ?? 0) - (indexById.get(right.id) ?? 0))
        .map((node) => node.id),
      cycle: true,
    };
  }
  return { orderedIds, cycle: false };
}

// A pending output has no URL yet. Give each producer a unique, plan-only reference
// so ordering, prompt slots, image deduplication and video seconds use the real resolvers.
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
) {
  try {
    return previewNodeFlowRequest(document, node, recovering);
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
  const live = previewNodeFlowGroupStep(document, node, step.runStatus === "unknown");
  const projected = step.pendingSourceIds.length
    ? previewNodeFlowGroupStep(
        projectPendingMedia(document, new Set(step.pendingSourceIds), true),
        node,
        step.runStatus === "unknown",
      )
    : live;
  return !live ||
    (billingEnabled && live.microUsd !== (step.localMicroUsd ?? step.microUsd)) ||
    projected?.signature !== step.signature
    ? "changed"
    : null;
}
