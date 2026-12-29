import {
  type FlowAgentRunReport,
  type FlowApproval,
  flowPlanDigest,
  flowProposalKey,
  flowRunActive,
  flowRunCaps,
  planNodeFlowGroupExecution,
  type RequestFlowRunAction,
} from "@repo/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { getDesktopAiNeed, showApiKeyToast } from "@/lib/api-keys";
import {
  buildFlowAgentRunReport,
  type FlowAgentRunRequest,
  prepareFlowAgentRun,
} from "@/lib/flow-agent-run";
import { findChangedFlowAgentNodes } from "@/lib/node-flow-agent-graph";
import type { NodeFlowGroupExecutionRunnerResult } from "@/lib/node-flow-group-execution-runner";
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
}: Pick<NodeFlowGroupExecutionArgs, "availableMicroUsd" | "billingEnabled"> & {
  flow: ReturnType<typeof useNodeFlow>;
  feed?: ReturnType<typeof useFlowRunFeed>;
  recordImageEdit?: NodeFlowEditor["recordImageEdit"];
}) {
  const { t } = useTranslation("nodeFlow");
  const [request, setRequest] = useState<FlowAgentRunRequest | null>(null);
  const ignored = useRef<string | null>(null);
  const restored = feed?.list?.proposal;
  useEffect(() => {
    if (!restored || request || ignored.current === flowProposalKey(restored)) return;
    const prepared = prepareFlowAgentRun(flow.readDocument(), restored, {
      title: t("flowAgent.run.title"),
      billingEnabled,
      autoBudgetMicroUsd: null,
    });
    if ("request" in prepared)
      setRequest({ ...prepared.request, id: flowProposalKey(restored), proposal: restored });
  }, [restored, request, flow, billingEnabled, t]);
  const [report, setReport] = useState<FlowAgentRunReport | null>(null);
  const [finished, setFinished] = useState<FlowAgentRunReport | null>(null);
  const [autoStart, setAutoStart] = useState(false);
  const [autoBudgetMicroUsd, setAutoBudget] = useState<number | null>(null);
  const budget = useRef<number | null>(null);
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
    availableMicroUsd,
    billingEnabled,
  });
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const posting = useRef(false);
  const hold = useRef<{ key: string; amount: number; command?: FlowApproval } | null>(null);
  const serverRuns = feed?.list?.runs.filter((r) => r.agent) ?? [];
  const accepted = serverRuns.find((r) => r.groupId === request?.id);
  const server = !!(feed?.list?.enabled || request?.proposal);
  const running =
    execution.view.phase === "running" || autoStart || starting || serverRuns.some(flowRunActive);
  const live = useRef({ running, availableMicroUsd });
  live.current = { running, availableMicroUsd };

  const setAutoBudgetMicroUsd = (value: number | null) => {
    budget.current = value;
    setAutoBudget(value);
  };

  const media = useFlowAgentMedia({
    flow,
    recordImageEdit,
    billingEnabled,
    availableMicroUsd,
    onReport: setReport,
    onFinished: setFinished,
    reserve: (total) => {
      if (hold.current || budget.current === null || total > budget.current) return false;
      setAutoBudgetMicroUsd(budget.current - total);
      return true;
    },
  });

  const submit = (action: RequestFlowRunAction) => {
    if (live.current.running || hold.current || (feed && !feed.list))
      return { error: "Nothing was requested. An earlier request is still running." };
    const prepared = prepareFlowAgentRun(flow.readDocument(), action, {
      title: t("flowAgent.run.title"),
      billingEnabled,
      availableMicroUsd: feed?.list?.enabled ? undefined : live.current.availableMicroUsd,
      autoBudgetMicroUsd: budget.current,
    });
    if ("error" in prepared) return prepared;
    const { state, totalMicroUsd } = prepared.receipt;
    setProblem(null);
    if (feed?.list?.enabled) {
      prepared.request.id = flowProposalKey(action);
      prepared.request.proposal = action;
    }
    if (state === "started" && budget.current !== null) {
      live.current.running = true;
      if (prepared.request.proposal) {
        hold.current = { key: prepared.request.id, amount: totalMicroUsd ?? 0 };
        prepared.receipt.state = "awaiting_approval";
      } else setAutoBudgetMicroUsd(budget.current - (totalMicroUsd ?? 0));
      setAutoStart(true);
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
      if (confirmed && budget.current !== null) {
        budget.current = Math.max(0, budget.current - held.amount);
        setAutoBudget(budget.current);
      }
    }
    if (confirmed) ignored.current = key;
    if (confirmed) setRequest((current) => (current?.id === key ? null : current));
  }, []);
  useEffect(() => {
    if (accepted) resolveStart(accepted.groupId, true);
  }, [accepted, resolveStart]);
  const start = useCallback(async () => {
    if (!server) return execution.start();
    if (
      !feed?.list?.enabled ||
      !request?.proposal ||
      posting.current ||
      accepted ||
      !plan?.canRun ||
      plan.totalMicroUsd === null
    )
      return;
    posting.current = true;
    setStarting(true);
    setProblem(null);
    const key = request.id;
    let confirmed = false;
    let uncertain = !!hold.current?.command;
    try {
      if (!(await flow.save())) return;
      const saved = flow.readDocument();
      const current = planNodeFlowGroupExecution(saved, request, { billingEnabled });
      const digest = await flowPlanDigest(plan);
      const held = hold.current;
      if (
        !current?.canRun ||
        digest !== (await flowPlanDigest(current)) ||
        findChangedFlowAgentNodes(saved, request.proposal.expectedRevisions) ||
        (held && held.amount > 0 && plan.totalMicroUsd !== held.amount) ||
        JSON.stringify(flowRunCaps(current)) !== JSON.stringify(flowRunCaps(plan))
      ) {
        setProblem("changed");
        return;
      }
      const command = held?.command ?? {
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
      hold.current = { key, amount: held?.amount ?? 0, command };
      uncertain = true;
      confirmed = await feed.approve(command, () => flow.readDocument() === saved);
      uncertain = false;
    } catch (error) {
      if (error instanceof ApiError && error.status && error.status < 500 && error.status !== 408) {
        uncertain = false;
        const need = getDesktopAiNeed(error.code);
        if (need && need !== "cloudBalance") showApiKeyToast(need);
        else setProblem(need || error.code === "INSUFFICIENT_BALANCE" ? "balance" : "changed");
      } else setProblem("unconfirmed");
    } finally {
      if (!uncertain) resolveStart(key, confirmed);
      await feed.refresh();
      posting.current = false;
      setStarting(false);
    }
  }, [server, execution, feed, request, accepted, plan, flow, billingEnabled, resolveStart]);
  useEffect(() => {
    if (!autoStart || !request || plan?.groupId !== request.id) return;
    setAutoStart(false);
    if (!plan.canRun) resolveStart(request.id, false);
    else void start();
  }, [autoStart, plan, request, start, resolveStart]);

  return {
    media,
    request: accepted ? null : request,
    server,
    serverRuns,
    startedHere: (key: string) => startedHere.current.has(key),
    starting,
    problem,
    held: !!hold.current,
    waiting: !!feed && (!feed.list || feed.list.revision > flow.document.revision),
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
        ignored.current = request?.id ?? null;
        setRequest(null);
      }
    },
    report,
    takeReport: () => setReport(null),
    finished,
    takeFinished: () => setFinished(null),
    autoBudgetMicroUsd,
    setAutoBudgetMicroUsd,
    billingEnabled,
  };
}

export type FlowAgentRunController = ReturnType<typeof useFlowAgentRun>;
