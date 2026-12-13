import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  type NodeFlowGroupExecutionPlan,
  planNodeFlowGroupExecution,
  readNodeFlowGroupExecutionRunStatus,
} from "@/lib/node-flow-group-execution";
import {
  type NodeFlowGroupExecutionRunnerDeps,
  type NodeFlowGroupExecutionRunnerResult,
  type NodeFlowGroupExecutionView,
  retryNodeFlowGroupExecutionStep,
  runNodeFlowGroupExecution,
} from "@/lib/node-flow-group-execution-runner";
import type { useNodeFlow } from "./use-node-flow";

type NodeFlowController = Pick<
  ReturnType<typeof useNodeFlow>,
  "document" | "readDocument" | "run" | "cancel"
>;

export interface NodeFlowGroupExecutionArgs {
  flow: NodeFlowController;
  groupId: string | null;
  /** Live balance from the page's user query; the planner blocks an unaffordable group. */
  availableMicroUsd?: number;
  billingEnabled?: boolean;
}

export interface NodeFlowGroupExecutionController {
  /** Plan for the currently opened group, re-planned on every document change. */
  plan: NodeFlowGroupExecutionPlan | null;
  /** Phase/step state the dialog renders. */
  view: NodeFlowGroupExecutionView;
  start: () => Promise<void>;
  retry: () => Promise<void>;
  cancel: () => Promise<void>;
  reset: () => void;
}

const IDLE_VIEW: NodeFlowGroupExecutionView = {
  phase: "idle",
  activeNodeId: null,
  failedNodeId: null,
  confirmedTotalMicroUsd: null,
};

/**
 * Page-level wiring for OR06 group execution.
 *
 * The pure decision/orchestration logic lives in `lib/node-flow-group-execution*.ts`; this hook
 * only adapts it to the editor: it hands the runner the regular guarded `flow.run` path, reads live
 * run status through `readDocument` (React state can lag one step behind), and keeps the dialog
 * view. No generation is submitted until the user confirms in the preflight dialog.
 */
export function useNodeFlowGroupExecution({
  flow,
  groupId,
  availableMicroUsd,
  billingEnabled = true,
}: NodeFlowGroupExecutionArgs): NodeFlowGroupExecutionController {
  const { t } = useTranslation("nodeFlow");
  const queryClient = useQueryClient();
  const [view, setView] = useState<NodeFlowGroupExecutionView>(IDLE_VIEW);
  const running = useRef(false);
  const cancelRequested = useRef(false);
  const activeNodeId = useRef<string | null>(null);
  const confirmedTotalMicroUsd = useRef<number | null>(null);

  const plan = useMemo(
    () =>
      groupId
        ? planNodeFlowGroupExecution(flow.document, groupId, {
            availableMicroUsd,
            billingEnabled,
          })
        : null,
    [availableMicroUsd, billingEnabled, flow.document, groupId],
  );

  const applyResult = useCallback(
    (result: NodeFlowGroupExecutionRunnerResult) => {
      activeNodeId.current = null;
      setView({
        phase: result.outcome,
        activeNodeId: null,
        failedNodeId: result.retryNodeId,
        confirmedTotalMicroUsd: confirmedTotalMicroUsd.current,
      });
      if (result.outcome === "completed") toast.success(t("groupExecution.done"));
      else if (result.outcome === "cancelled") toast.info(t("groupExecution.cancelled"));
      else if (result.outcome === "timedOut") toast.error(t("groupExecution.timeout"));
      else toast.error(t("groupExecution.failed"));
    },
    [t],
  );

  const createDeps = useCallback(
    (): NodeFlowGroupExecutionRunnerDeps => ({
      run: async (nodeId) => {
        activeNodeId.current = nodeId;
        setView((current) => ({ ...current, phase: "running", activeNodeId: nodeId }));
        await flow.run(nodeId);
        // If Stop was clicked while run() was still in pre-taskId admission, cancel the
        // newly accepted task immediately instead of leaving paid provider work running.
        if (cancelRequested.current) {
          await flow.cancel(nodeId);
        }
      },
      getStatus: (nodeId) => readNodeFlowGroupExecutionRunStatus(flow.readDocument(), nodeId),
      sleep: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
      isCancelled: () => cancelRequested.current,
    }),
    [flow],
  );

  const start = useCallback(async () => {
    if (running.current || !groupId) return;
    // Re-plan against the freshly applied document so a stale preflight cannot start a run that
    // just became blocked (or revive a member that finished while the dialog was open).
    const current = planNodeFlowGroupExecution(flow.readDocument(), groupId, {
      availableMicroUsd,
      billingEnabled,
    });
    if (!current?.canRun || (billingEnabled && current.totalMicroUsd === null)) return;
    running.current = true;
    cancelRequested.current = false;
    activeNodeId.current = null;
    confirmedTotalMicroUsd.current = current.totalMicroUsd;
    setView({
      phase: "running",
      activeNodeId: null,
      failedNodeId: null,
      confirmedTotalMicroUsd: current.totalMicroUsd,
    });
    try {
      applyResult(await runNodeFlowGroupExecution(current, createDeps()));
    } finally {
      running.current = false;
      void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
    }
  }, [applyResult, availableMicroUsd, billingEnabled, createDeps, flow, groupId, queryClient]);

  const retry = useCallback(async () => {
    const failedNodeId = view.failedNodeId;
    if (running.current || !groupId || !failedNodeId) return;
    const current = planNodeFlowGroupExecution(flow.readDocument(), groupId, {
      availableMicroUsd,
      billingEnabled,
      retryNodeId: failedNodeId,
    });
    if (!current?.canRun || (billingEnabled && current.totalMicroUsd === null)) {
      if (current && !current.canRun) toast.error(t("groupExecution.blocked"));
      return;
    }
    running.current = true;
    cancelRequested.current = false;
    confirmedTotalMicroUsd.current = current.totalMicroUsd;
    setView({
      phase: "running",
      activeNodeId: failedNodeId,
      failedNodeId,
      confirmedTotalMicroUsd: current.totalMicroUsd,
    });
    try {
      const retried = await retryNodeFlowGroupExecutionStep(current, failedNodeId, createDeps());
      if (retried.outcome !== "completed") {
        applyResult(retried);
        return;
      }
      // Resume the remaining pending steps; both the retried node and earlier successes are now
      // skipped by the runner, so nothing is ever charged twice.
      applyResult(await runNodeFlowGroupExecution(current, createDeps()));
    } finally {
      running.current = false;
      void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
    }
  }, [
    applyResult,
    availableMicroUsd,
    billingEnabled,
    createDeps,
    flow,
    groupId,
    queryClient,
    t,
    view.failedNodeId,
  ]);

  const cancel = useCallback(async () => {
    if (!running.current) return;
    cancelRequested.current = true;
    const nodeId = activeNodeId.current;
    if (nodeId) await flow.cancel(nodeId);
  }, [flow]);

  const reset = useCallback(() => {
    if (running.current) return;
    cancelRequested.current = false;
    activeNodeId.current = null;
    confirmedTotalMicroUsd.current = null;
    setView(IDLE_VIEW);
  }, []);

  return { plan, view, start, retry, cancel, reset };
}
