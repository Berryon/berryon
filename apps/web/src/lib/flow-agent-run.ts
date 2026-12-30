import type {
  FlowAgentRunReceipt,
  FlowAgentRunReport,
  NodeFlowDocument,
  RequestFlowRunAction,
} from "@repo/shared";
import { flowRegenerationBaselines } from "@repo/shared";
import { ApiError } from "./api";
import { getNodeFlowRun } from "./node-flow";
import { findChangedFlowAgentNodes } from "./node-flow-agent-graph";
import {
  type NodeFlowExecutionTarget,
  type NodeFlowGroupExecutionReason,
  planNodeFlowGroupExecution,
} from "./node-flow-group-execution";
import type { NodeFlowGroupExecutionStepOutcome } from "./node-flow-group-execution-runner";

export type FlowGenerationMode = "manual" | "automatic";

export function canAutoGenerate(
  mode: FlowGenerationMode,
  total: number | null,
  available?: number,
) {
  return (
    mode === "automatic" &&
    total !== null &&
    available !== undefined &&
    Number.isFinite(available) &&
    total <= available
  );
}

const RECONCILED_CODES = new Set([
  "FLOW_CHANGED",
  "FLOW_DISABLED",
  "FLOW_INVALID_INPUT",
  "MODEL_RETIRED",
  "INSUFFICIENT_BALANCE",
  "NOT_FOUND",
  "QUOTE_CHANGED",
]);

export function flowApprovalRejected(error: unknown, resent: boolean): error is ApiError {
  if (!(error instanceof ApiError) || !error.status) return false;
  if (error.status >= 500 || error.status === 408) return false;
  return !resent || RECONCILED_CODES.has(error.code ?? "");
}

export interface FlowAgentRunRequest extends NodeFlowExecutionTarget {
  proposal?: RequestFlowRunAction;
  server?: boolean;
  followUp?: string;
  automaticRedo?: boolean;
}

const REASONS: Record<NodeFlowGroupExecutionReason, string> = {
  empty: "None of these nodes can be generated.",
  emptyPrompt: "A node has neither a prompt nor connected text.",
  promptTooLong: "A combined prompt is too long.",
  unsupportedInputType: "A connected input is not supported by that node's model settings.",
  missingReference: "A connected node has no media yet.",
  nodeRunning: "One of these nodes is already running.",
  otherNodeRunning: "Another node is still running. Ask the user to wait for it.",
  nodeUnknown: "A node has an unconfirmed earlier submission that the user must recover.",
  cycle: "The connections form a loop.",
  nothingToRun: "All of these nodes already have results. Set regenerate for new ones.",
  modelRetired: "This model is no longer available. Choose another model.",
  unknownCost: "The price cannot be estimated with the current settings.",
  insufficientBalance: "The user's balance does not cover this request.",
};

function missingSources(document: NodeFlowDocument, target: NodeFlowExecutionTarget): string[] {
  const requested = new Set(target.nodeIds);
  return document.nodes
    .filter(
      (node) =>
        (node.type === "image" || node.type === "video") &&
        !node.media &&
        !requested.has(node.id) &&
        document.edges.some((edge) => edge.source === node.id && requested.has(edge.target)),
    )
    .map((node) => node.title);
}

export function createFlowAgentRequest(
  document: NodeFlowDocument,
  action: Pick<
    RequestFlowRunAction,
    "toolCallId" | "nodeIds" | "regenerate" | "automaticRedo" | "followUp"
  >,
  title: string,
): FlowAgentRunRequest {
  return {
    id: `flow-agent:${action.toolCallId}`,
    title,
    nodeIds: action.nodeIds,
    ...(action.followUp && { followUp: action.followUp }),
    ...(action.automaticRedo && { automaticRedo: true }),
    ...(action.regenerate && {
      regenerate: flowRegenerationBaselines(document, action.nodeIds),
    }),
  };
}

export function prepareFlowAgentRun(
  document: NodeFlowDocument,
  action: Pick<
    RequestFlowRunAction,
    "toolCallId" | "nodeIds" | "regenerate" | "automaticRedo" | "followUp" | "expectedRevisions"
  >,
  options: {
    title: string;
    billingEnabled: boolean;
    availableMicroUsd?: number;
    mode: FlowGenerationMode;
  },
): { request: FlowAgentRunRequest; receipt: FlowAgentRunReceipt } | { error: string } {
  const changed = findChangedFlowAgentNodes(document, action.expectedRevisions);
  if (changed) return { error: `${changed} Nothing was requested.` };
  const request = createFlowAgentRequest(document, action, options.title);
  const plan = planNodeFlowGroupExecution(document, request, options);
  if (
    !plan ||
    plan.reasons.some((reason) => reason !== "insufficientBalance" && reason !== "unknownCost")
  ) {
    const missing = missingSources(document, request);
    const reasons = (plan?.reasons ?? ["unknownCost" as const]).map((reason) => REASONS[reason]);
    const hint = missing.length ? ` Without media: ${missing.join(", ")}. Include them too.` : "";
    return { error: `Nothing was requested. ${reasons.join(" ")}${hint}`.slice(0, 500) };
  }
  const totalMicroUsd = options.billingEnabled ? plan.totalMicroUsd : null;
  const automatic =
    plan.canRun && canAutoGenerate(options.mode, totalMicroUsd, options.availableMicroUsd);
  return {
    request,
    receipt: {
      state: automatic ? "started" : "awaiting_approval",
      nodeIds: plan.steps
        .filter((step) => step.runStatus !== "succeeded")
        .map((step) => step.nodeId),
      totalMicroUsd,
    },
  };
}

export function buildFlowAgentRunReport(
  document: NodeFlowDocument,
  request: FlowAgentRunRequest,
  steps: readonly NodeFlowGroupExecutionStepOutcome[],
): FlowAgentRunReport | null {
  const outcomes = new Map(steps.map((step) => [step.nodeId, step.result]));
  const nodes = document.nodes
    .filter((node) => outcomes.has(node.id))
    .map((node) => {
      const base = { nodeId: node.id, title: node.title.slice(0, 255) };
      const outcome = outcomes.get(node.id);
      if (outcome === "succeeded" || outcome === "skipped")
        return { ...base, result: "succeeded" as const };
      if (outcome === "blocked") return { ...base, result: "not_started" as const };
      const error = getNodeFlowRun(document, node.id)?.error?.slice(0, 500);
      return { ...base, result: "failed" as const, ...(error && { error }) };
    });
  if (nodes.length === 0) return null;
  return {
    type: "flow_run",
    ...(request.followUp && { followUp: request.followUp }),
    ...(request.automaticRedo && { automaticRedo: true }),
    nodes,
  };
}
