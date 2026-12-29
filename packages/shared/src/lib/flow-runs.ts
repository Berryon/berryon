import { z } from "zod";
import {
  MAX_NODE_FLOW_RESULT_BATCHES,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  nodeFlowDocumentSchema,
} from "../schemas/node-flow";
import {
  type RequestFilmAudioAction,
  type RequestFlowRunAction,
  requestFilmAudioActionSchema,
  requestFlowRunActionSchema,
} from "../schemas/node-flow-agent";
import { type FlowAudioReceipt, isFlowAudio } from "./node-flow-audio";
import { fitFilmToVoices } from "./node-flow-film";
import type { NodeFlowGroupExecutionPlan } from "./node-flow-group-execution";
import { getNodeFlowBaseline } from "./node-flow-group-execution";
import { getNodeFlowRun, isNodeFlowRunActive } from "./node-flow-input";

function hash(value: string): string {
  let high = 0xdeadbeef;
  let low = 0x41c6ce57;
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    high = Math.imul(high ^ code, 2654435761);
    low = Math.imul(low ^ code, 1597334677);
  }
  high = Math.imul(high ^ (high >>> 16), 2246822507) ^ Math.imul(low ^ (low >>> 13), 3266489909);
  low = Math.imul(low ^ (low >>> 16), 2246822507) ^ Math.imul(high ^ (high >>> 13), 3266489909);
  return (4294967296 * (2097151 & low) + (high >>> 0)).toString(36);
}

export function getFlowAgentNodeRevision(node: NodeFlowNode): string {
  return hash(
    canonicalFlowValue([
      node.type,
      node.title,
      node.text,
      node.draft,
      node.media?.id,
      node.media?.url,
    ]),
  );
}

export function getFlowAgentFilmRevision(document: NodeFlowDocument): string {
  const clips = document.nodes
    .filter((node) => node.type === "video")
    .map((node) => [node.id, node.media?.id ?? null]);
  return hash(canonicalFlowValue([document.timeline ?? null, clips]));
}

export function flowProposalKey(action: Pick<RequestFlowRunAction, "runId" | "toolCallId">) {
  return `flow-agent:${action.runId}:${action.toolCallId}`;
}
export function flowRegenerationBaselines(doc: NodeFlowDocument, ids: readonly string[]) {
  return Object.fromEntries(ids.map((id) => [id, getNodeFlowBaseline(doc, id)]));
}

export type FlowProposal = RequestFlowRunAction | RequestFilmAudioAction;
export const flowProposalSchema = z.discriminatedUnion("_type", [
  requestFlowRunActionSchema,
  requestFilmAudioActionSchema,
]);
export function flowProposalNodeIds(input: { proposal?: FlowProposal; nodeIds?: string[] }) {
  return input.proposal?._type === "request_flow_run" ? input.proposal.nodeIds : input.nodeIds;
}

export type FlowStepReceipt = NodeFlowRunRecord | FlowAudioReceipt;

const money = z.number().int().nonnegative();
export const approveFlowRunSchema = z.strictObject({
  projectId: z.uuid(),
  approvalId: z.uuid(),
  groupId: z.string().min(1).max(1024),
  proposal: flowProposalSchema.optional(),
  nodeIds: z.array(z.string().min(1).max(128)).min(1).max(50).optional(),
  baselines: z.record(z.string(), z.string().nullable()).optional(),
  revision: z.number().int().nonnegative(),
  seen: z.number().int().nonnegative(),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  caps: z
    .array(z.strictObject({ nodeId: z.string().min(1).max(128), amount: money }))
    .min(1)
    .max(50),
  total: money,
});
export type FlowApproval = z.infer<typeof approveFlowRunSchema>;
export type FlowRunStatus =
  | "active"
  | "stopping"
  | "stopped"
  | "completed"
  | "partial"
  | "failed"
  | "review";
export type FlowStepPhase =
  | "waiting"
  | "prepared"
  | "admitted"
  | "skipped"
  | "blocked"
  | "cancelled"
  | "failed"
  | "succeeded"
  | "partial";
export interface FlowRunView {
  id: string;
  agent?: { titles: Record<string, string>; followUp?: string; continued: boolean } | null;
  sequence: number;
  approvalId: string;
  groupId: string;
  status: FlowRunStatus;
  reason: string | null;
  total: number;
  remainingMicroUsd?: number;
  version: number;
  projectedRevision: number | null;
  steps: {
    nodeId: string;
    phase: FlowStepPhase;
    attached: boolean;
    receipt: FlowStepReceipt | null;
    errorCode: string | null;
    charged: number | null;
    reserved: number;
  }[];
}
export interface FlowRunList {
  proposal?: FlowProposal;
  enabled: boolean;
  revision: number;
  runs: FlowRunView[];
}

export function flowRunCanContinue(status: FlowRunStatus, followUp?: string) {
  return status === "failed" || status === "partial" || (status === "completed" && !!followUp);
}

export function flowRunActive(run: Pick<FlowRunView, "status">) {
  return run.status === "active" || run.status === "stopping";
}

export function flowRunCaps(plan: NodeFlowGroupExecutionPlan) {
  return plan.steps
    .filter((step) => step.runStatus !== "succeeded")
    .map((step) => ({ nodeId: step.nodeId, amount: step.microUsd ?? -1 }));
}

export function canonicalFlowValue(value: unknown): string {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

export async function flowPlanDigest(plan: NodeFlowGroupExecutionPlan) {
  const bytes = new TextEncoder().encode(
    canonicalFlowValue(
      plan.steps.map((s) => [
        s.nodeId,
        s.type,
        s.runStatus === "succeeded",
        s.upstreamNodeIds,
        s.pendingSourceIds,
        s.signature ? JSON.parse(s.signature) : null,
      ]),
    ),
  );
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}

export function flowStepMatches(base: NodeFlowDocument, live: NodeFlowDocument, nodeId: string) {
  const visited = new Set<string>();
  function same(id: string): boolean {
    if (visited.has(id)) return true;
    visited.add(id);
    const read = (doc: NodeFlowDocument) => {
      const node = doc.nodes.find((n) => n.id === id);
      if (!node) return null;
      const { type, draft, text, media, origin, resultPreview } = node;
      const edges = doc.edges.filter((e) => e.target === id);
      const run = getNodeFlowRun(doc, id);
      return {
        type,
        draft,
        text,
        media,
        origin,
        resultPreview,
        edges,
        attempt: run?.id,
        status: run?.status,
      };
    };
    const old = read(base);
    return (
      !!old &&
      canonicalFlowValue(old) === canonicalFlowValue(read(live)) &&
      old.edges.every((e) => same(e.source))
    );
  }
  return same(nodeId);
}

export function attachFlowResults(
  doc: NodeFlowDocument,
  receipts: FlowStepReceipt[],
  snapshot: NodeFlowDocument = doc,
) {
  let next = doc;
  for (const run of receipts) {
    if (isFlowAudio(run)) {
      const media = run.media;
      if (!media || !next.nodes.some((node) => node.id === run.nodeId && node.type === "audio"))
        continue;
      const candidate = {
        ...next,
        nodes: next.nodes.map((node) => (node.id === run.nodeId ? { ...node, media } : node)),
      };
      if (!nodeFlowDocumentSchema.safeParse(candidate).success) continue;
      const fitted = fitFilmToVoices(candidate, { snapshot, voiceIds: new Set([run.nodeId]) });
      if (fitted === candidate || nodeFlowDocumentSchema.safeParse(fitted).success) next = fitted;
      continue;
    }
    const node = next.nodes.find((n) => n.id === run.nodeId);
    if (
      !node ||
      next.runs.some((r) => r.id === run.id) ||
      isNodeFlowRunActive(getNodeFlowRun(next, node.id))
    )
      continue;
    const first =
      run.status === "succeeded" ? run.results.find((r) => r.mediaType === node.type) : null;
    let updated = node;
    if (first) {
      const earlier =
        node.resultHistory ??
        next.runs
          .filter((r) => r.nodeId === node.id && r.status === "succeeded" && r.results.length)
          .map((r) => ({ runId: r.id, mediaIds: [...new Set(r.results.map((x) => x.mediaId))] }));
      updated = {
        ...node,
        media: {
          id: first.mediaId,
          url: first.url,
          width: first.width,
          height: first.height,
          ...(run.request.kind === "video" && { duration: run.request.input.duration }),
        },
        origin: { runId: run.id, mediaId: first.mediaId },
        resultHistory: [
          ...earlier,
          { runId: run.id, mediaIds: [...new Set(run.results.map((x) => x.mediaId))] },
        ].slice(-MAX_NODE_FLOW_RESULT_BATCHES),
      };
      delete updated.resultPreview;
    }
    const nodes = next.nodes.map((n) => (n.id === node.id ? updated : n));
    const retained = new Set(
      nodes.flatMap((n) => [
        n.origin?.runId,
        n.resultPreview?.runId,
        ...(n.resultHistory ?? []).map((b) => b.runId),
      ]),
    );
    const runs = [...next.runs.filter((r) => r.nodeId !== node.id || retained.has(r.id)), run];
    const parsed = nodeFlowDocumentSchema.safeParse({ ...next, nodes, runs });
    if (parsed.success) next = parsed.data;
  }
  return next;
}
