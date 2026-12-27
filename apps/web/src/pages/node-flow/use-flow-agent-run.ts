import type { FlowAgentRunReport, RequestFlowRunAction } from "@repo/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  buildFlowAgentRunReport,
  type FlowAgentRunRequest,
  prepareFlowAgentRun,
} from "@/lib/flow-agent-run";
import type { NodeFlowGroupExecutionRunnerResult } from "@/lib/node-flow-group-execution-runner";
import {
  type NodeFlowGroupExecutionArgs,
  useNodeFlowGroupExecution,
} from "./use-node-flow-group-execution";

export function useFlowAgentRun({
  flow,
  availableMicroUsd,
  billingEnabled = true,
}: Pick<NodeFlowGroupExecutionArgs, "flow" | "availableMicroUsd" | "billingEnabled">) {
  const { t } = useTranslation("nodeFlow");
  const [request, setRequest] = useState<FlowAgentRunRequest | null>(null);
  const [report, setReport] = useState<FlowAgentRunReport | null>(null);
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
  const running = execution.view.phase === "running" || autoStart;
  const live = useRef({ running, availableMicroUsd });
  live.current = { running, availableMicroUsd };

  const setAutoBudgetMicroUsd = (value: number | null) => {
    budget.current = value;
    setAutoBudget(value);
  };

  const submit = (action: RequestFlowRunAction) => {
    if (live.current.running)
      return { error: "Nothing was requested. An earlier request is still running." };
    const prepared = prepareFlowAgentRun(flow.readDocument(), action, {
      title: t("flowAgent.run.title"),
      billingEnabled,
      availableMicroUsd: live.current.availableMicroUsd,
      autoBudgetMicroUsd: budget.current,
    });
    if ("error" in prepared) return prepared;
    const { state, totalMicroUsd } = prepared.receipt;
    if (state === "started" && budget.current !== null) {
      live.current.running = true;
      setAutoBudgetMicroUsd(budget.current - (totalMicroUsd ?? 0));
      setAutoStart(true);
    }
    setRequest(prepared.request);
    return prepared;
  };

  const { plan, start } = execution;
  useEffect(() => {
    if (!autoStart || !request || plan?.groupId !== request.id) return;
    setAutoStart(false);
    void start();
  }, [autoStart, plan, request, start]);

  return {
    request,
    plan,
    view: execution.view,
    running,
    awaitingNodeIds: () =>
      new Set(
        live.current.running || !request ? [] : (plan?.steps ?? []).map((step) => step.nodeId),
      ),
    submit,
    approve: start,
    retry: execution.retry,
    cancel: execution.cancel,
    dismiss: () => {
      if (!live.current.running) setRequest(null);
    },
    report,
    takeReport: () => setReport(null),
    autoBudgetMicroUsd,
    setAutoBudgetMicroUsd,
    billingEnabled,
  };
}

export type FlowAgentRunController = ReturnType<typeof useFlowAgentRun>;
