import type { FlowAgentRunReceipt, FlowAgentRunReport, RequestFlowMediaAction } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type MediaProposal, mediaSource, prepareFlowMedia } from "@/lib/flow-agent-media";
import { canAutoGenerate, type FlowGenerationMode } from "@/lib/flow-agent-run";
import { getNodeFlowRun, isNodeFlowRunActive } from "@/lib/node-flow";
import type { NodeFlowRunOutcome } from "./use-node-flow";
import type { NodeFlowEditor } from "./use-node-flow-editor";
import type { NodeFlowGroupExecutionArgs } from "./use-node-flow-group-execution";

interface Batch extends MediaProposal {
  phase: "pending" | "checking" | "running" | "changed" | "blocked" | "failed";
  attempts?: Array<{ nodeId: string; outcome: NodeFlowRunOutcome }>;
  results?: FlowAgentRunReport["nodes"];
}
type Options = Pick<NodeFlowGroupExecutionArgs, "flow" | "availableMicroUsd"> & {
  billingEnabled: boolean;
  recordImageEdit?: NodeFlowEditor["recordImageEdit"];
  mode: FlowGenerationMode;
  onReport: (report: FlowAgentRunReport) => void;
  onFinished?: (report: FlowAgentRunReport) => void;
};

export function useFlowAgentMedia(options: Options) {
  const { t } = useTranslation("nodeFlow");
  const { flow, recordImageEdit, onReport, onFinished, billingEnabled } = options;
  const [batch, setBatch] = useState<Batch | null>(null);
  const current = useRef<Batch | null>(null);
  const pending = useRef<AbortController | null>(null);
  const seen = useRef(new Set<string>());
  const live = useRef(options);
  live.current = options;
  const update = (value: Batch | null) => {
    current.current = value;
    setBatch(value);
  };
  useEffect(() => () => pending.current?.abort(), []);
  const valid = (proposal: MediaProposal) =>
    proposal.items.every(({ edit }) =>
      mediaSource(flow.readDocument(), proposal.action, edit.nodeId),
    ) &&
    (proposal.totalMicroUsd === null ||
      proposal.totalMicroUsd <= (live.current.availableMicroUsd ?? Infinity));

  async function start(proposal: MediaProposal, signal: AbortSignal) {
    const running: Batch = { ...proposal, phase: "running" };
    update(running);
    const attempts = await Promise.all(
      proposal.items.map(async ({ edit, title, request }) => {
        const nodeId = crypto.randomUUID();
        const outcome = await flow
          .run(nodeId, {
            approvedMicroUsd: request.approvedMicroUsd,
            signal,
            check: () =>
              mediaSource(flow.readDocument(), proposal.action, edit.nodeId) ? null : "changed",
            imageEdit: {
              sourceId: edit.nodeId,
              title,
              request,
              signal,
              onInsert: (before, after) => recordImageEdit?.(nodeId, before, after),
            },
          })
          .catch((): NodeFlowRunOutcome => ({ status: "failed", error: t("runFailed") }));
        return { nodeId, outcome };
      }),
    );
    if (!signal.aborted) update({ ...running, attempts });
  }

  useEffect(() => {
    if (!batch?.attempts || batch.phase !== "running" || batch !== current.current) return;
    const results: FlowAgentRunReport["nodes"] = [];
    for (const [index, { nodeId, outcome }] of batch.attempts.entries()) {
      const { edit, title, sourceTitle } = batch.items[index];
      const run = getNodeFlowRun(flow.readDocument(), nodeId);
      const matches = run && run.id === outcome.runId;
      if (matches && isNodeFlowRunActive(run) && run.status !== "unknown") return;
      const success = matches && run.status === "succeeded" && run.results.length > 0;
      const error =
        (matches && run.error) ||
        outcome.error ||
        t(outcome.errorCode === "changed" ? "groupExecution.inputsChanged" : "runFailed");
      results.push({
        nodeId: matches ? nodeId : edit.nodeId,
        title: `${title} · ${sourceTitle}`.slice(0, 255),
        operation: edit.operation,
        result: success ? "succeeded" : matches ? "failed" : "not_started",
        ...(!success && { error: error.slice(0, 500) }),
      });
    }
    const failed = results.some((r) => r.result !== "succeeded");
    const followUp = batch.action.followUp;
    current.current = failed ? { ...batch, phase: "failed", results } : null;
    setBatch(current.current);
    if (failed || followUp)
      onReport({ type: "flow_run", nodes: results, ...(followUp && { followUp }) });
    else onFinished?.({ type: "flow_run", nodes: results });
  }, [batch, flow, onReport, onFinished, t]);

  const prepare = (action: RequestFlowMediaAction, signal: AbortSignal) =>
    prepareFlowMedia(flow.readDocument(), action, {
      billingEnabled,
      t,
      signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    });
  async function submit(
    action: RequestFlowMediaAction,
    isActive: () => boolean = () => true,
  ): Promise<{ error: string } | { receipt: FlowAgentRunReceipt }> {
    const key = JSON.stringify([action.runId, action.toolCallId]);
    if (
      seen.current.has(key) ||
      current.current?.phase === "checking" ||
      current.current?.phase === "running"
    )
      return { error: "A media edit is already in progress or was requested earlier." };
    seen.current.add(key);
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const proposal = await prepare(action, controller.signal);
    if (controller.signal.aborted || !isActive()) return { error: "The request was stopped." };
    if ("error" in proposal) return proposal;
    if (!valid(proposal))
      return { error: "Source changed or insufficient balance. Nothing was requested." };
    const total = proposal.totalMicroUsd;
    const automatic = canAutoGenerate(live.current.mode, total, live.current.availableMicroUsd);
    if (automatic) void start(proposal, controller.signal);
    else update({ ...proposal, phase: "pending" });
    return {
      receipt: {
        state: automatic ? "started" : "awaiting_approval",
        nodeIds: action.edits.map((edit) => edit.nodeId),
        totalMicroUsd: total,
      },
    };
  }

  async function approve() {
    if (!batch || batch !== current.current || !["pending", "changed"].includes(batch.phase))
      return;
    const controller = new AbortController();
    pending.current?.abort();
    pending.current = controller;
    update({ ...batch, phase: "checking" });
    const next = await prepare(batch.action, controller.signal);
    if (controller.signal.aborted) return;
    if ("error" in next || !valid(next)) {
      update({ ...batch, phase: "blocked" });
      return;
    }
    if (JSON.stringify(next.items) !== JSON.stringify(batch.items)) {
      update({ ...next, phase: "changed" });
      return;
    }
    await start(next, controller.signal);
  }
  return {
    busy: batch?.phase === "checking" || batch?.phase === "running",
    awaitingNodeIds:
      batch && (batch.phase === "pending" || batch.phase === "changed")
        ? batch.items.map(({ edit }) => edit.nodeId)
        : [],
    batch,
    submit,
    approve,
    dismiss: () => {
      if (current.current?.phase !== "running") {
        pending.current?.abort();
        update(null);
      }
    },
  };
}
export type FlowAgentMediaController = ReturnType<typeof useFlowAgentMedia>;
