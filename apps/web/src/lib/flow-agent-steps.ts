import type { FlowAgentRunReport, FlowRunView, NodeFlowDocument, NodeFlowNode } from "@repo/shared";
import { getNodeFlowRun } from "./node-flow";

export type FlowAgentStepKind = "reference" | "keyframe" | "image" | "video";
export type FlowAgentItemState = "pending" | "queued" | "active" | "done" | "failed" | "skipped";

export interface FlowAgentItem {
  nodeId: string;
  title: string;
  type: NodeFlowNode["type"] | null;
  state: FlowAgentItemState;
  result: string | null;
  reference: string | null;
}

const STEP_ORDER: readonly FlowAgentStepKind[] = ["reference", "keyframe", "image", "video"];

const PHASE_STATES: Record<FlowRunView["steps"][number]["phase"], FlowAgentItemState> = {
  waiting: "queued",
  prepared: "active",
  admitted: "active",
  succeeded: "done",
  partial: "done",
  skipped: "done",
  failed: "failed",
  blocked: "skipped",
  cancelled: "skipped",
};

export function flowAgentItem(
  document: NodeFlowDocument,
  nodeId: string,
  state: FlowAgentItemState,
  options: { title?: string; result?: string | null } = {},
): FlowAgentItem {
  const node = document.nodes.find((item) => item.id === nodeId);
  const sources = new Set(
    document.edges.filter((edge) => edge.target === nodeId).map((edge) => edge.source),
  );
  const reference = document.nodes.find(
    (item) => sources.has(item.id) && item.type === "image" && item.media,
  );
  return {
    nodeId,
    title: node?.title || options.title || "",
    type: node?.type ?? null,
    state,
    result: state === "done" ? (options.result ?? node?.media?.url ?? null) : null,
    reference: reference?.media?.url ?? null,
  };
}

export function flowAgentServerItems(document: NodeFlowDocument, run: FlowRunView) {
  return run.steps.map((step) =>
    flowAgentItem(document, step.nodeId, PHASE_STATES[step.phase], {
      title: run.agent?.titles[step.nodeId],
      result: step.receipt?.results[0]?.url,
    }),
  );
}

export function flowAgentReportItems(
  document: NodeFlowDocument,
  nodes: FlowAgentRunReport["nodes"],
  run?: FlowRunView,
) {
  const fromServer = new Map(
    run && flowAgentServerItems(document, run).map((item) => [item.nodeId, item]),
  );
  return nodes.map(
    ({ nodeId, title, result }) =>
      fromServer.get(nodeId) ??
      flowAgentItem(
        document,
        nodeId,
        result === "succeeded" ? "done" : result === "failed" ? "failed" : "skipped",
        { title },
      ),
  );
}

function stepKind(document: NodeFlowDocument, nodeId: string): FlowAgentStepKind {
  const types = new Map(document.nodes.map((node) => [node.id, node.type]));
  if (types.get(nodeId) === "video") return "video";
  const feeds = (type: NodeFlowNode["type"]) =>
    document.edges.some((edge) => edge.source === nodeId && types.get(edge.target) === type);
  const hasImageInput = document.edges.some(
    (edge) => edge.target === nodeId && types.get(edge.source) === "image",
  );
  if (feeds("video") && (hasImageInput || !feeds("image"))) return "keyframe";
  return feeds("image") ? "reference" : "image";
}

export function groupFlowAgentItems(document: NodeFlowDocument, items: readonly FlowAgentItem[]) {
  const groups = new Map<FlowAgentStepKind, FlowAgentItem[]>();
  for (const item of items) {
    const kind = stepKind(document, item.nodeId);
    groups.set(kind, [...(groups.get(kind) ?? []), item]);
  }
  return STEP_ORDER.flatMap((kind) => {
    const members = groups.get(kind);
    return members ? [{ kind, items: members }] : [];
  });
}

const ERROR_CODE = /^[\w.:-]+$/;

export interface FlowAgentFailure {
  titles: string[];
  code: string | null;
  text: string | null;
}

export function flowAgentFailures(
  document: NodeFlowDocument,
  nodes: FlowAgentRunReport["nodes"],
): FlowAgentFailure[] {
  const failures = new Map<string, FlowAgentFailure>();
  for (const { nodeId, title, result, error } of nodes) {
    if (result !== "failed") continue;
    const run = getNodeFlowRun(document, nodeId);
    const text = error && !ERROR_CODE.test(error) ? error : null;
    const code = text ? null : (run?.status === "failed" && run.errorCode) || error || null;
    const key = `${code}\n${text}`;
    const failure = failures.get(key) ?? { titles: [], code, text };
    if (title) failure.titles.push(title);
    failures.set(key, failure);
  }
  return [...failures.values()];
}

export function flowAgentUncharged(
  document: NodeFlowDocument,
  nodes: FlowAgentRunReport["nodes"],
  run?: FlowRunView,
): boolean {
  const steps = new Map(run?.steps.map((step) => [step.nodeId, step]));
  return nodes.every(({ nodeId, result }) => {
    if (result !== "failed") return true;
    const step = steps.get(nodeId);
    return step ? step.charged === 0 : getNodeFlowRun(document, nodeId)?.status === "failed";
  });
}

export function flowAgentDockPadding(
  side: "left" | "right",
  panelWidth: number,
  viewportWidth: number,
) {
  const docked = viewportWidth - panelWidth >= 320 ? panelWidth : 0;
  const px = (value: number): `${number}px` => `${value}px`;
  return {
    top: px(90),
    bottom: px(90),
    left: px(60 + (side === "left" ? docked : 0)),
    right: px(60 + (side === "right" ? docked : 0)),
  };
}
