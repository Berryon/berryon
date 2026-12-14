import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  isNodeFlowGroupExecutionNodeDone,
  type NodeFlowGroupExecutionPlan,
  planNodeFlowGroupExecution,
  readNodeFlowGroupExecutionRunStatus,
} from "@/lib/node-flow-group-execution";
import {
  createNodeFlowConcurrencyLimiter,
  NODE_FLOW_GROUP_EXECUTION_CONCURRENCY,
  type NodeFlowConcurrencyLimiter,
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
  /** Nodes owned by other groups' in-flight runs (so the dialog can ignore their activity). */
  ownedActiveNodeIds: ReadonlySet<string>;
  /** Phase/step state the dialog renders. */
  view: NodeFlowGroupExecutionView;
  start: () => Promise<void>;
  retry: () => Promise<void>;
  cancel: () => Promise<void>;
  /** Clears a finished group's view (defaults to the opened group); a running group is kept. */
  reset: (groupId?: string | null) => void;
}

const IDLE_VIEW: NodeFlowGroupExecutionView = {
  phase: "idle",
  activeNodeIds: [],
  failedNodeId: null,
  failedNodeIds: [],
  blockedNodeIds: [],
  confirmedTotalMicroUsd: null,
};

interface GroupRunState {
  cancelRequested: boolean;
  abort: AbortController;
  activeNodeIds: Set<string>;
  confirmedTotalMicroUsd: number | null;
}

/**
 * Page-level wiring for OR06 group execution.
 *
 * The pure decision/orchestration logic lives in `lib/node-flow-group-execution*.ts`; this hook
 * only adapts it to the editor: it hands the runner the regular guarded `flow.run` path, reads live
 * run status through `readDocument` (React state can lag one step behind), and keeps one dialog
 * view per group. No generation is submitted until the user confirms in the preflight dialog.
 *
 * Several groups may run at the same time: each has its own view/cancel state and they all draw
 * from one shared concurrency limiter, so the total number of in-flight submissions stays bounded
 * no matter how many groups were started.
 */
export function useNodeFlowGroupExecution({
  flow,
  groupId,
  availableMicroUsd,
  billingEnabled = true,
}: NodeFlowGroupExecutionArgs): NodeFlowGroupExecutionController {
  const { t } = useTranslation("nodeFlow");
  const queryClient = useQueryClient();
  const [views, setViews] = useState<Record<string, NodeFlowGroupExecutionView>>({});
  const runs = useRef(new Map<string, GroupRunState>());
  const limiter = useRef<NodeFlowConcurrencyLimiter | null>(null);
  limiter.current ??= createNodeFlowConcurrencyLimiter(NODE_FLOW_GROUP_EXECUTION_CONCURRENCY);

  const view = (groupId ? views[groupId] : undefined) ?? IDLE_VIEW;

  const ownedActiveNodeIds = useMemo(() => {
    const owned = new Set<string>();
    for (const [id, other] of Object.entries(views)) {
      if (id === groupId || other.phase !== "running") continue;
      for (const nodeId of other.activeNodeIds) owned.add(nodeId);
    }
    return owned;
  }, [groupId, views]);

  const plan = useMemo(
    () =>
      groupId
        ? planNodeFlowGroupExecution(flow.document, groupId, {
            availableMicroUsd,
            billingEnabled,
            ownedActiveNodeIds,
          })
        : null,
    [availableMicroUsd, billingEnabled, flow.document, groupId, ownedActiveNodeIds],
  );

  const patchView = useCallback(
    (id: string, patch: (current: NodeFlowGroupExecutionView) => NodeFlowGroupExecutionView) => {
      setViews((current) => ({ ...current, [id]: patch(current[id] ?? IDLE_VIEW) }));
    },
    [],
  );

  /** Active nodes of the other running groups, read live so a second start sees fresh state. */
  const otherOwnedActive = useCallback((id: string) => {
    const owned = new Set<string>();
    for (const [otherId, state] of runs.current) {
      if (otherId === id) continue;
      for (const nodeId of state.activeNodeIds) owned.add(nodeId);
    }
    return owned;
  }, []);

  const applyResult = useCallback(
    (id: string, result: NodeFlowGroupExecutionRunnerResult) => {
      const state = runs.current.get(id);
      state?.activeNodeIds.clear();
      patchView(id, () => ({
        phase: result.outcome,
        activeNodeIds: [],
        failedNodeId: result.retryNodeId,
        failedNodeIds: result.failedNodeIds,
        blockedNodeIds: result.steps
          .filter((step) => step.result === "blocked")
          .map((step) => step.nodeId),
        confirmedTotalMicroUsd: state?.confirmedTotalMicroUsd ?? null,
      }));
      if (result.outcome === "completed") toast.success(t("groupExecution.done"));
      else if (result.outcome === "cancelled") toast.info(t("groupExecution.cancelled"));
      else if (result.outcome === "timedOut") toast.error(t("groupExecution.timeout"));
      else toast.error(t("groupExecution.failed"));
    },
    [patchView, t],
  );

  const createDeps = useCallback(
    (id: string, state: GroupRunState): NodeFlowGroupExecutionRunnerDeps => {
      const publishActive = () =>
        patchView(id, (current) => ({ ...current, activeNodeIds: [...state.activeNodeIds] }));
      return {
        run: async (nodeId) => {
          state.activeNodeIds.add(nodeId);
          publishActive();
          await flow.run(nodeId);
          // If Stop was clicked while run() was still in pre-taskId admission, cancel the
          // newly accepted task immediately instead of leaving paid provider work running.
          if (state.cancelRequested) {
            await flow.cancel(nodeId);
          }
        },
        getStatus: (nodeId) => readNodeFlowGroupExecutionRunStatus(flow.readDocument(), nodeId),
        isComplete: (nodeId) => isNodeFlowGroupExecutionNodeDone(flow.readDocument(), nodeId),
        sleep: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
        isCancelled: () => state.cancelRequested,
        onStep: (update) => {
          // A finished step is no longer in flight (it keeps its slot only while polling).
          if (state.activeNodeIds.delete(update.nodeId)) publishActive();
        },
      };
    },
    [flow, patchView],
  );

  const begin = useCallback((id: string, confirmedTotalMicroUsd: number | null): GroupRunState => {
    const state: GroupRunState = {
      cancelRequested: false,
      abort: new AbortController(),
      activeNodeIds: new Set(),
      confirmedTotalMicroUsd,
    };
    runs.current.set(id, state);
    return state;
  }, []);

  const finishRun = useCallback(
    (id: string, state: GroupRunState) => {
      if (runs.current.get(id) === state) runs.current.delete(id);
      void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
    },
    [queryClient],
  );

  const start = useCallback(async () => {
    if (!groupId || runs.current.has(groupId)) return;
    // Re-plan against the freshly applied document so a stale preflight cannot start a run that
    // just became blocked (or revive a member that finished while the dialog was open).
    const current = planNodeFlowGroupExecution(flow.readDocument(), groupId, {
      availableMicroUsd,
      billingEnabled,
      ownedActiveNodeIds: otherOwnedActive(groupId),
    });
    if (!current?.canRun || (billingEnabled && current.totalMicroUsd === null)) return;
    const state = begin(groupId, current.totalMicroUsd);
    patchView(groupId, () => ({
      phase: "running",
      activeNodeIds: [],
      failedNodeId: null,
      failedNodeIds: [],
      blockedNodeIds: [],
      confirmedTotalMicroUsd: current.totalMicroUsd,
    }));
    try {
      applyResult(
        groupId,
        await runNodeFlowGroupExecution(current, createDeps(groupId, state), {
          limiter: limiter.current ?? undefined,
          signal: state.abort.signal,
        }),
      );
    } finally {
      finishRun(groupId, state);
    }
  }, [
    applyResult,
    availableMicroUsd,
    begin,
    billingEnabled,
    createDeps,
    finishRun,
    flow,
    groupId,
    otherOwnedActive,
    patchView,
  ]);

  const retry = useCallback(async () => {
    const failedNodeId = view.failedNodeId;
    if (!groupId || !failedNodeId || runs.current.has(groupId)) return;
    const current = planNodeFlowGroupExecution(flow.readDocument(), groupId, {
      availableMicroUsd,
      billingEnabled,
      retryNodeId: failedNodeId,
      ownedActiveNodeIds: otherOwnedActive(groupId),
    });
    if (!current?.canRun || (billingEnabled && current.totalMicroUsd === null)) {
      if (current && !current.canRun) toast.error(t("groupExecution.blocked"));
      return;
    }
    const state = begin(groupId, current.totalMicroUsd);
    patchView(groupId, () => ({
      phase: "running",
      activeNodeIds: [failedNodeId],
      failedNodeId,
      failedNodeIds: [],
      blockedNodeIds: [],
      confirmedTotalMicroUsd: current.totalMicroUsd,
    }));
    const options = { limiter: limiter.current ?? undefined, signal: state.abort.signal };
    try {
      const retried = await retryNodeFlowGroupExecutionStep(
        current,
        failedNodeId,
        createDeps(groupId, state),
        options,
      );
      if (retried.outcome !== "completed") {
        applyResult(groupId, retried);
        return;
      }
      // Resume the remaining pending steps; both the retried node and earlier successes are now
      // skipped by the runner, so nothing is ever charged twice.
      applyResult(
        groupId,
        await runNodeFlowGroupExecution(current, createDeps(groupId, state), options),
      );
    } finally {
      finishRun(groupId, state);
    }
  }, [
    applyResult,
    availableMicroUsd,
    begin,
    billingEnabled,
    createDeps,
    finishRun,
    flow,
    groupId,
    otherOwnedActive,
    patchView,
    t,
    view.failedNodeId,
  ]);

  const cancel = useCallback(async () => {
    const state = groupId ? runs.current.get(groupId) : undefined;
    if (!state) return;
    state.cancelRequested = true;
    state.abort.abort();
    await Promise.all([...state.activeNodeIds].map((nodeId) => flow.cancel(nodeId)));
  }, [flow, groupId]);

  const reset = useCallback(
    (id?: string | null) => {
      const target = id ?? groupId;
      if (!target || runs.current.has(target)) return;
      setViews((current) => {
        if (!(target in current)) return current;
        const rest = { ...current };
        delete rest[target];
        return rest;
      });
    },
    [groupId],
  );

  return { plan, ownedActiveNodeIds, view, start, retry, cancel, reset };
}
