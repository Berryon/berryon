import { type NodeFlowDocument, type NodeFlowNode, quoteVideoMicroUsd } from "@repo/shared";
import { isNodeFlowRunActive, resolveNodeFlowRunInput } from "./node-flow";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings";
import { getNodeFlowReferences, projectNodeFlowPrompt } from "./node-flow-references";
import { getNodeFlowRunLifecycle } from "./node-flow-run-lifecycle";
import { resolveNodeFlowVideoSettings } from "./node-flow-video-settings";

export type NodeFlowGroupExecutionReason =
  | "empty"
  | "unsupported"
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

export interface NodeFlowGroupExecutionStep {
  nodeId: string;
  title: string;
  type: NodeFlowNode["type"];
  /** List price in micro-USD; null when the node cannot be priced. */
  microUsd: number | null;
  runStatus: NodeFlowGroupExecutionRunStatus;
}

export interface NodeFlowGroupExecutionPlan {
  groupId: string;
  title: string;
  steps: NodeFlowGroupExecutionStep[];
  /** Cost this confirmed run will actually spend, i.e. the pending members only. */
  totalMicroUsd: number | null;
  reasons: NodeFlowGroupExecutionReason[];
  canRun: boolean;
}

export interface NodeFlowGroupExecutionOptions {
  availableMicroUsd?: number;
  billingEnabled?: boolean;
  /** When retrying one failed/unknown step, relax only that node's failure/unknown blocker. */
  retryNodeId?: string;
}

/** Reason order is stable so the preflight always lists blockers in the same priority. */
const REASON_ORDER: readonly NodeFlowGroupExecutionReason[] = [
  "empty",
  "unsupported",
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
  unsupportedNodeType: "unsupported",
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
  videoInvalidClipDuration: "unsupportedInputType",
  invalidVideoParameters: "unknownCost",
};

/**
 * Plans one-shot execution of a node group (matrix OR06).
 *
 * Pure and read-only: it never submits generation tasks, spends balance or mutates the document.
 * Group members are ordered by the intra-group edge topology (sources first, same layer by the
 * group's own member order) and blocked with explicit reasons so a preflight dialog can explain
 * why a run is not possible.
 *
 * The plan models resumable group runs: members that already succeeded are skipped, so
 * `totalMicroUsd` is the exact amount the confirmed run will spend. All content/status reasons are
 * evaluated against pending members only, because a skipped member's state cannot affect this run.
 * Run-input feasibility reuses `resolveNodeFlowRunInput` (the paid run path's validator) with the
 * pending group members allowed to provide their media later in the same run, so a confirmed plan
 * cannot fail immediately on unsupported input types, missing media or video input modes.
 *
 * Returns null when the document has no group with this id. Unknown/duplicate group member ids are
 * skipped defensively (the frozen schema normally forbids them).
 */
export function planNodeFlowGroupExecution(
  document: NodeFlowDocument,
  groupId: string,
  options: NodeFlowGroupExecutionOptions = {},
): NodeFlowGroupExecutionPlan | null {
  const group = (document.groups ?? []).find((item) => item.id === groupId);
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

  const microUsdByNode = new Map<string, number | null>();
  const runStatusByNode = new Map<string, NodeFlowGroupExecutionRunStatus>();
  for (const node of members) {
    microUsdByNode.set(node.id, quoteNodeMicroUsd(document, node));
    runStatusByNode.set(node.id, readNodeFlowGroupExecutionRunStatus(document, node.id));
  }

  const steps: NodeFlowGroupExecutionStep[] = orderedIds.map((nodeId) => {
    const node = nodesById.get(nodeId) as NodeFlowNode;
    return {
      nodeId: node.id,
      title: node.title,
      type: node.type,
      microUsd: microUsdByNode.get(node.id) ?? null,
      runStatus: runStatusByNode.get(node.id) ?? "idle",
    };
  });

  const executable = members.filter((node) => node.type === "image" || node.type === "video");
  const pending = executable.filter(
    (node) => runStatusByNode.get(node.id) !== "succeeded" || node.id === options.retryNodeId,
  );
  const pendingIds = new Set(pending.map((node) => node.id));
  for (const node of executable) {
    microUsdByNode.set(node.id, quoteNodeMicroUsd(document, node, pendingIds));
  }
  const totalMicroUsd = sumExecutableMicroUsd(pending, microUsdByNode);

  const reasons: NodeFlowGroupExecutionReason[] = [];
  const addReason = (reason: NodeFlowGroupExecutionReason) => {
    if (!reasons.includes(reason)) reasons.push(reason);
  };

  if (steps.length === 0) addReason("empty");
  if (members.some((node) => node.type !== "image" && node.type !== "video")) {
    addReason("unsupported");
  }

  // A cycle already blocks the run and its fallback order cannot describe media production, so the
  // input checks would only add misleading noise on top of the cycle reason.
  if (!cycle) {
    const pendingSources = new Set(pending.map((node) => node.id));
    const inputIssues = new Set<NodeFlowGroupExecutionReason>();
    for (const node of pending) {
      // Only producers scheduled before this node will have media when it runs.
      const availableSources = new Set(
        [...pendingSources].filter(
          (sourceId) => (orderIndex.get(sourceId) ?? -1) < (orderIndex.get(node.id) ?? -1),
        ),
      );
      const issue = readRunInputIssue(document, node, availableSources);
      if (issue) inputIssues.add(issue);
    }
    for (const reason of REASON_ORDER) {
      if (inputIssues.has(reason)) addReason(reason);
    }
  }

  if (steps.some((step) => step.runStatus === "active")) addReason("nodeRunning");
  const groupNodeIds = new Set(group.nodeIds);
  if (document.runs.some((run) => !groupNodeIds.has(run.nodeId) && isNodeFlowRunActive(run))) {
    addReason("otherNodeRunning");
  }
  // An unknown submission may already own a paid task; block normal start, allow explicit retry on that node.
  if (steps.some((step) => step.runStatus === "unknown" && step.nodeId !== options.retryNodeId))
    addReason("nodeUnknown");
  if (cycle) addReason("cycle");
  if (executable.length > 0 && pending.length === 0) addReason("nothingToRun");
  const billingEnabled = options.billingEnabled ?? true;
  if (billingEnabled && pending.length > 0 && totalMicroUsd === null) addReason("unknownCost");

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
    reasons,
    canRun: reasons.length === 0 && steps.length > 0,
  };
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

function quoteNodeMicroUsd(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  pendingMediaSourceIds?: ReadonlySet<string>,
): number | null {
  if (node.type === "image") {
    try {
      const references = getNodeFlowReferences(document, node.id);
      const { referenceImages } = projectNodeFlowPrompt(node.draft, references, {
        checkLength: false,
      });
      const pendingImageCount = references.filter(
        (ref) => ref.type === "image" && !ref.media && pendingMediaSourceIds?.has(ref.nodeId),
      ).length;
      return resolveNodeFlowImageGeneration(node, referenceImages.length + pendingImageCount)
        .microUsd;
    } catch {
      return null;
    }
  }
  if (node.type === "video") {
    try {
      // Video pricing only depends on settings (model/duration/resolution), never on the inputs.
      const settings = resolveNodeFlowVideoSettings(node);
      return quoteVideoMicroUsd({
        modelId: settings.model,
        duration: settings.duration,
        resolution: settings.resolution,
      }).microUsd;
    } catch {
      return null;
    }
  }
  return null;
}

function sumExecutableMicroUsd(
  executable: readonly NodeFlowNode[],
  microUsdByNode: ReadonlyMap<string, number | null>,
): number | null {
  if (executable.length === 0) return 0;
  let total = 0;
  for (const node of executable) {
    const microUsd = microUsdByNode.get(node.id);
    if (microUsd === null || microUsd === undefined) return null;
    total += microUsd;
  }
  return total;
}
