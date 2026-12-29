import {
  canonicalFlowValue,
  type FlowAgentRunReport,
  type FlowApproval,
  flowPlanDigest,
  flowProposalKey,
  flowRunActive,
  flowRunCaps,
  planNodeFlowGroupExecution,
  type RequestFlowRunAction,
} from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { getDesktopAiNeed, showApiKeyToast } from "@/lib/api-keys";
import { refreshDesktopBalance } from "@/lib/desktop-account";
import { isFilmRun } from "@/lib/flow-agent-film-summary";
import {
  buildFlowAgentRunReport,
  canAutoGenerate,
  createFlowAgentRequest,
  type FlowAgentRunRequest,
  type FlowGenerationMode,
  flowApprovalRejected,
  prepareFlowAgentRun,
} from "@/lib/flow-agent-run";
import { flowTopUp, flowTopUpSnapshot } from "@/lib/flow-agent-top-up";
import { findChangedFlowAgentNodes } from "@/lib/node-flow-agent-graph";
import type { NodeFlowGroupExecutionRunnerResult } from "@/lib/node-flow-group-execution-runner";
import { openRechargeDialog, useRechargeStore } from "@/stores/use-recharge-store";
import { useFlowAgentMedia } from "./use-flow-agent-media";
import type { useFlowRunFeed } from "./use-flow-server-runs";
import type { useNodeFlow } from "./use-node-flow";
import type { NodeFlowEditor } from "./use-node-flow-editor";
import {
  type NodeFlowGroupExecutionArgs,
  useNodeFlowGroupExecution,
} from "./use-node-flow-group-execution";

export function useFlowAgentRun({
  recordImageEdit,
  flow,
  feed,
  availableMicroUsd,
  billingEnabled = true,
  filmLock,
}: Pick<NodeFlowGroupExecutionArgs, "availableMicroUsd" | "billingEnabled"> & {
  flow: ReturnType<typeof useNodeFlow>;
  feed?: ReturnType<typeof useFlowRunFeed>;
  recordImageEdit?: NodeFlowEditor["recordImageEdit"];
  filmLock?: RefObject<boolean>;
}) {
  const { t } = useTranslation("nodeFlow");
  const [request, setRequest] = useState<FlowAgentRunRequest | null>(null);
  const queryClient = useQueryClient();
  const refreshBalance = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
    refreshDesktopBalance();
  }, [queryClient]);
  const dialogOpen = useRechargeStore((s) => s.isOpen);
  useEffect(
    () =>
      useRechargeStore.subscribe((next, prev) => {
        if (prev.isOpen && !next.isOpen) refreshBalance();
      }),
    [refreshBalance],
  );
  const topUp = useMemo(
    () => flowTopUp(feed?.ownerId, feed?.projectId),
    [feed?.ownerId, feed?.projectId],
  );
  const [report, setReport] = useState<FlowAgentRunReport | null>(null);
  const [finished, setFinished] = useState<FlowAgentRunReport | null>(null);
  const [autoStart, setAutoStart] = useState<number | null>(null);
  const [mode, setMode] = useState<FlowGenerationMode>("manual");
  const [problem, setProblem] = useState<string | null>(null);
  const hold = useRef<{ key: string; amount: number; command?: FlowApproval } | null>(null);
  const seen = useRef(new Set<string>());
  const waiting = !!feed && (!feed.list || feed.list.revision > flow.document.revision);
  useEffect(() => {
    if (request || waiting || !feed?.list) return;
    const intent = topUp.read();
    const local =
      intent && !intent.server && !feed.list.enabled && intent.action._type === "request_flow_run"
        ? intent.action
        : undefined;
    const { proposal } = feed.list;
    const action = proposal?._type === "request_flow_run" ? proposal : local;
    if (!action || action.projectId !== feed.projectId) return;
    const id = flowProposalKey(action);
    if (seen.current.has(id)) return;
    const title = t("flowAgent.run.title");
    const document = flow.readDocument();
    const prepared = prepareFlowAgentRun(document, action, {
      title,
      billingEnabled,
      mode: "manual",
    });
    if ("error" in prepared && (!intent || flowProposalKey(intent.action) !== id)) return;
    const restored =
      "request" in prepared ? prepared.request : createFlowAgentRequest(document, action, title);
    setRequest({ ...restored, id, proposal: action, server: feed.list.enabled });
    setProblem(null);
  }, [feed, waiting, flow, request, t, topUp, billingEnabled]);
  const onResult = useCallback(
    ({ outcome, steps }: NodeFlowGroupExecutionRunnerResult) => {
      if (!request) return;
      const unsuccessful =
        (outcome === "failed" || outcome === "timedOut") &&
        steps.some(
          (step) =>
            step.result !== "blocked" &&
            step.error !== "notStarted" &&
            step.result !== "succeeded" &&
            step.result !== "skipped",
        );
      if (unsuccessful || (outcome === "completed" && request.followUp))
        setReport(buildFlowAgentRunReport(flow.readDocument(), request, steps));
      else if (outcome === "completed")
        setFinished(buildFlowAgentRunReport(flow.readDocument(), request, steps));
      if (outcome === "completed") setRequest(null);
    },
    [flow, request],
  );
  const execution = useNodeFlowGroupExecution({
    flow,
    onResult,
    groupId: request?.id ?? null,
    target: request ?? undefined,
    availableMicroUsd: hold.current?.command ? undefined : availableMicroUsd,
    billingEnabled,
  });
  const [starting, setStarting] = useState(false);
  const posting = useRef(false);
  const agentRuns = feed?.list?.runs.filter((r) => r.agent) ?? [];
  const filmRuns = agentRuns.filter((r) => isFilmRun(r, flow.document));
  const serverRuns = agentRuns.filter((r) => !filmRuns.includes(r));
  const filmActive = filmRuns.some(flowRunActive);
  const filmBusy = !!filmLock?.current || filmActive;
  const accepted = serverRuns.find((r) => r.groupId === request?.id);
  const server = !!(feed?.list?.enabled || request?.server);
  const paused = agentRuns
    .filter((run) => run.status === "active" && run.reason === "INSUFFICIENT_BALANCE")
    .map((run) => run.id)
    .join(",");
  useEffect(() => {
    if (paused) refreshBalance();
  }, [paused, refreshBalance]);
  const running =
    execution.view.phase === "running" ||
    autoStart !== null ||
    starting ||
    serverRuns.some(flowRunActive);
  const live = useRef({ running, filmActive, availableMicroUsd, mode });
  live.current = { running, filmActive, availableMicroUsd, mode };
  const filmTurn = useCallback(() => !!filmLock?.current || live.current.filmActive, [filmLock]);

  const media = useFlowAgentMedia({
    flow,
    recordImageEdit,
    billingEnabled,
    availableMicroUsd,
    onReport: setReport,
    onFinished: setFinished,
    mode: hold.current ? "manual" : mode,
    topUp,
    canResume:
      !waiting &&
      !running &&
      !filmBusy &&
      !dialogOpen &&
      !hold.current &&
      !flow.conflict &&
      !!feed?.list,
  });

  const submit = (action: RequestFlowRunAction) => {
    if (live.current.running || hold.current || filmTurn() || (feed && !feed.list))
      return { error: "Nothing was requested. An earlier request is still running." };
    const key = flowProposalKey(action);
    if (seen.current.has(key) || serverRuns.some((r) => r.groupId === key))
      return { error: "This proposal was already requested." };
    const prepared = prepareFlowAgentRun(flow.readDocument(), action, {
      title: t("flowAgent.run.title"),
      billingEnabled,
      availableMicroUsd: live.current.availableMicroUsd,
      mode: live.current.mode,
    });
    if ("error" in prepared) return prepared;
    const { state, totalMicroUsd } = prepared.receipt;
    setProblem(null);
    if (request) topUp.clear(request.id);
    seen.current.add(key);
    prepared.request.id = key;
    prepared.request.proposal = action;
    prepared.request.server = !!feed?.list?.enabled;
    if (state === "started" && totalMicroUsd !== null) {
      prepared.receipt.automatic = true;
      live.current.running = true;
      if (prepared.request.server) {
        hold.current = { key, amount: totalMicroUsd };
        prepared.receipt.state = "awaiting_approval";
      }
      setAutoStart(totalMicroUsd);
    }
    setRequest(prepared.request);
    return prepared;
  };

  const { plan } = execution;
  const startedHere = useRef(new Set<string>());
  const resolveStart = useCallback((key: string, confirmed: boolean) => {
    const held = hold.current;
    if (held?.key === key) {
      hold.current = null;
      if (confirmed) startedHere.current.add(key);
    }
    if (confirmed) seen.current.add(key);
    if (confirmed) setRequest((current) => (current?.id === key ? null : current));
  }, []);
  useEffect(() => {
    if (accepted) {
      topUp.clear(accepted.groupId);
      resolveStart(accepted.groupId, true);
    }
  }, [accepted, resolveStart, topUp]);
  const start = useCallback(async () => {
    if (!request?.proposal || accepted || startedHere.current.has(request.id)) return;
    const replay = hold.current?.command;
    if (!replay && (waiting || flow.conflict || filmTurn())) return;
    if (
      !hold.current &&
      findChangedFlowAgentNodes(flow.readDocument(), request.proposal.expectedRevisions)
    ) {
      setProblem("changed");
      return;
    }
    topUp.clear(request.id);
    if (!server && !replay) return execution.start();
    if (!feed || posting.current) return;
    if (!replay && (!feed.list?.enabled || !plan?.canRun || plan.totalMicroUsd === null)) return;
    posting.current = true;
    setStarting(true);
    setProblem(null);
    const key = request.id;
    let confirmed = false;
    let uncertain = !!replay;
    try {
      if (replay) {
        confirmed = await feed.approve(replay, () => true, true);
        uncertain = !confirmed;
        if (!confirmed) setProblem("unconfirmed");
        return;
      }
      if (!plan || plan.totalMicroUsd === null || !feed.list) return;
      if (!(await flow.save())) return;
      const saved = flow.readDocument();
      const current = planNodeFlowGroupExecution(saved, request, { billingEnabled });
      const digest = await flowPlanDigest(plan);
      const held = hold.current;
      if (
        !current?.canRun ||
        digest !== (await flowPlanDigest(current)) ||
        findChangedFlowAgentNodes(saved, request.proposal.expectedRevisions) ||
        (held && plan.totalMicroUsd !== held.amount) ||
        JSON.stringify(flowRunCaps(current)) !== JSON.stringify(flowRunCaps(plan))
      ) {
        setProblem("changed");
        return;
      }
      const command: FlowApproval = {
        projectId: feed.projectId,
        approvalId: crypto.randomUUID(),
        groupId: key,
        proposal: request.proposal,
        baselines: request.regenerate,
        revision: saved.revision,
        seen: Math.max(0, ...feed.list.runs.map((r) => r.sequence)),
        digest,
        caps: flowRunCaps(plan),
        total: plan.totalMicroUsd,
      };
      hold.current = { key, amount: plan.totalMicroUsd, command };
      uncertain = true;
      confirmed = await feed.approve(command, () => flow.readDocument() === saved);
      uncertain = false;
    } catch (error) {
      if (flowApprovalRejected(error, !!replay)) {
        uncertain = false;
        const need = getDesktopAiNeed(error.code);
        if (need && need !== "cloudBalance") showApiKeyToast(need);
        else if (need || error.status === 402 || error.code === "INSUFFICIENT_BALANCE") {
          setProblem("balance");
          refreshBalance();
        } else setProblem("changed");
      } else setProblem("unconfirmed");
    } finally {
      if (!uncertain) resolveStart(key, confirmed);
      await feed.refresh();
      posting.current = false;
      setStarting(false);
    }
  }, [
    server,
    execution,
    feed,
    request,
    accepted,
    plan,
    flow,
    billingEnabled,
    resolveStart,
    waiting,
    topUp,
    refreshBalance,
    filmTurn,
  ]);
  useEffect(() => {
    if (autoStart === null || !request || plan?.groupId !== request.id || waiting) return;
    setAutoStart(null);
    if (
      !plan.canRun ||
      (request.server && !feed?.list?.enabled) ||
      plan.totalMicroUsd !== autoStart ||
      flow.conflict ||
      !canAutoGenerate("automatic", autoStart, availableMicroUsd)
    ) {
      if (
        plan.totalMicroUsd !== autoStart ||
        canAutoGenerate("automatic", autoStart, availableMicroUsd)
      )
        setProblem("changed");
      resolveStart(request.id, false);
    } else void start();
  }, [
    autoStart,
    plan,
    request,
    start,
    resolveStart,
    availableMicroUsd,
    waiting,
    flow.conflict,
    feed?.list?.enabled,
  ]);

  const resume = useRef(start);
  resume.current = start;
  useEffect(() => {
    if (!request?.proposal || !plan || waiting || accepted || !feed?.list) return;
    const intent = topUp.read();
    if (intent?.action._type !== "request_flow_run") return;
    const id = flowProposalKey(intent.action);
    if (
      !billingEnabled ||
      intent.server !== feed.list.enabled ||
      (feed.list.proposal && flowProposalKey(feed.list.proposal) !== id) ||
      intent.server !== server ||
      request.id !== id ||
      canonicalFlowValue(intent.action) !== canonicalFlowValue(request.proposal) ||
      intent.total !== plan.totalMicroUsd ||
      flow.conflict ||
      findChangedFlowAgentNodes(flow.readDocument(), intent.action.expectedRevisions) ||
      intent.snapshot !== flowTopUpSnapshot(flow.readDocument(), plan)
    ) {
      topUp.clear(id);
      if (request.id === id) setProblem("changed");
      return;
    }
    if (
      dialogOpen ||
      running ||
      filmBusy ||
      posting.current ||
      hold.current ||
      media.busy ||
      !plan.canRun ||
      !canAutoGenerate("automatic", intent.total, availableMicroUsd)
    )
      return;
    void topUp.claim(id).then((claimed) => {
      if (claimed) void resume.current();
    });
  }, [
    request,
    plan,
    waiting,
    accepted,
    feed,
    topUp,
    billingEnabled,
    server,
    flow,
    dialogOpen,
    running,
    filmBusy,
    media.busy,
    availableMicroUsd,
  ]);

  const recharge = () => {
    if (
      !request?.proposal ||
      !plan ||
      plan.totalMicroUsd === null ||
      waiting ||
      running ||
      hold.current
    )
      return;
    topUp.remember({
      action: request.proposal,
      server,
      total: plan.totalMicroUsd,
      snapshot: flowTopUpSnapshot(flow.document, plan),
    });
    openRechargeDialog("insufficient_balance");
  };

  return {
    media,
    request: accepted ? null : request,
    server,
    serverRuns,
    filmRuns,
    filmBusy,
    topUp,
    dialogOpen,
    refreshBalance,
    occupied: () => live.current.running || !!hold.current || posting.current || media.busy,
    publish: (next: FlowAgentRunReport, continueAgent: boolean) =>
      continueAgent ? setReport(next) : setFinished(next),
    startedHere: (key: string) => startedHere.current.has(key),
    starting,
    problem,
    held: !!hold.current,
    waiting,
    recharge,
    refresh: feed?.refresh,
    stop: async (id: string) => {
      try {
        await feed?.stop(id);
      } catch {
        toast.error(t("groupExecution.stopFailed"));
      }
      await feed?.refresh();
    },
    plan,
    view: execution.view,
    running,
    awaitingNodeIds: () =>
      new Set(
        live.current.running || !request ? [] : (plan?.steps ?? []).map((step) => step.nodeId),
      ),
    submit,
    approve: start,
    retry: server ? start : execution.retry,
    cancel: execution.cancel,
    dismiss: () => {
      if (!live.current.running && !hold.current) {
        if (request) {
          seen.current.add(request.id);
          topUp.clear(request.id);
        }
        setRequest(null);
      }
    },
    report,
    takeReport: () => setReport(null),
    finished,
    takeFinished: () => setFinished(null),
    mode,
    setMode,
    availableMicroUsd,
    billingEnabled,
  };
}

export type FlowAgentRunController = ReturnType<typeof useFlowAgentRun>;
