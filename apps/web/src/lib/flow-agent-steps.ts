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

export function flowAgentPicture(document: NodeFlowDocument, nodeId: string): string | null {
  const node = document.nodes.find((item) => item.id === nodeId);
  if (node?.type === "image" && node.media) return node.media.url;
  if (node?.type !== "video") return null;
  const sources = new Set(
    document.edges.filter((edge) => edge.target === nodeId).map((edge) => edge.source),
  );
  const frame = document.nodes.find(
    (item) => sources.has(item.id) && item.type === "image" && item.media,
  );
  return frame?.media?.url ?? null;
}

export function flowAgentFocus(
  node: { x: number; y: number; width: number; height: number },
  view: { width: number; height: number; zoom: number },
  covered: { left: number; right: number; top: number; bottom: number },
) {
  const free = {
    width: Math.max(120, view.width - covered.left - covered.right),
    height: Math.max(120, view.height - covered.top - covered.bottom),
  };
  const fit = Math.min((free.width * 0.9) / node.width, (free.height * 0.9) / node.height, 1);
  const zoom = Math.min(Math.max(view.zoom, 0.5), fit);
  return {
    x: node.x + node.width / 2 - (covered.left - covered.right) / 2 / zoom,
    y: node.y + node.height / 2 - (covered.top - covered.bottom) / 2 / zoom,
    zoom,
  };
}

export function flowAgentItem(
  document: NodeFlowDocument,
  nodeId: string,
  state: FlowAgentItemState,
  options: { title?: string; result?: string | null } = {},
): FlowAgentItem {
  const node = document.nodes.find((item) => item.id === nodeId);
  const result = state === "done" ? (options.result ?? node?.media?.url ?? null) : null;
  return {
    nodeId,
    title: node?.title || options.title || "",
    type: node?.type ?? null,
    state: state === "done" && !result ? "skipped" : state,
    result,
    reference: node?.type === "video" ? flowAgentPicture(document, nodeId) : null,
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

const width = (character: string) => (character.charCodeAt(0) > 0x2e7f ? 2 : 1);

function shortenMiddle(title: string, limit: number): string {
  const characters = Array.from(title);
  const total = characters.reduce((sum, character) => sum + width(character), 0);
  if (total <= limit) return title;
  const take = (source: string[], budget: number) => {
    let used = 0;
    return source.filter((character) => {
      used += width(character);
      return used <= budget;
    });
  };
  const head = take(characters, Math.ceil((limit - 1) / 2));
  const tail = take([...characters].reverse(), Math.floor((limit - 1) / 2)).reverse();
  return `${head.join("").trimEnd()}…${tail.join("").trimStart()}`;
}

export function flowAgentLabels(items: readonly FlowAgentItem[], limit: number) {
  const titles = items.map(({ title }) => Array.from(title));
  const labels = items.map(({ title }) => shortenMiddle(title, limit));
  const repeated = labels.filter((label, index) => labels.indexOf(label) !== index);
  return new Map(
    items.map((item, index) => {
      if (!repeated.includes(labels[index])) return [item, labels[index]];
      const rivals = titles.filter(
        (_, other) => labels[other] === labels[index] && items[other].title !== item.title,
      );
      const own = titles[index];
      const differs = own.findIndex((character, at) =>
        rivals.some((rival) => rival[at] !== character),
      );
      if (differs < 0) return [item, labels[index]];
      return [item, shortenMiddle(`…${own.slice(differs).join("")}`, limit)];
    }),
  );
}
