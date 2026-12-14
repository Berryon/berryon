import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { getNodeFlowRun } from "@/lib/node-flow";
import {
  collectNodeFlowGroupExecutionRecoveryNodeIds,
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
  /** Live progress of every group that is running (including ones whose dialog is closed). */
  runningProgress: Readonly<Record<string, { done: number; total: number }>>;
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
  completedCount: 0,
  totalCount: 0,
  confirmedTotalMicroUsd: null,
};

interface GroupRunState {
  cancelRequested: boolean;
  abort: AbortController;
  activeNodeIds: Set<string>;
  confirmedTotalMicroUsd: number | null;
  totalCount: number;
  completedCount: number;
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
        completedCount: state?.completedCount ?? 0,
        totalCount: state?.totalCount ?? 0,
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
        patchView(id, (current) => ({
          ...current,
          activeNodeIds: [...state.activeNodeIds],
          completedCount: state.completedCount,
        }));
      return {
        run: async (nodeId) => {
          state.activeNodeIds.add(nodeId);
          publishActive();
          const outcome = await flow.run(nodeId);
          // If Stop was clicked while run() was still in pre-taskId admission, cancel the
          // newly accepted task immediately instead of leaving paid provider work running.
          if (state.cancelRequested) {
            await flow.cancel(nodeId);
          }
          // Hand the outcome to the runner: a blocked/failed run started nothing, so the node's
          // status still belongs to an older run and must not count as this step's result.
          return { status: outcome.status, error: outcome.error };
        },
        getRunId: (nodeId) => getNodeFlowRun(flow.readDocument(), nodeId)?.id ?? null,
        getStatus: (nodeId) => readNodeFlowGroupExecutionRunStatus(flow.readDocument(), nodeId),
        isComplete: (nodeId) => isNodeFlowGroupExecutionNodeDone(flow.readDocument(), nodeId),
        sleep: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
        isCancelled: () => state.cancelRequested,
        onStep: (update) => {
          if (update.result === "succeeded" || update.result === "skipped") {
            state.completedCount += 1;
          }
          // A finished step is no longer in flight (it keeps its slot only while polling).
          state.activeNodeIds.delete(update.nodeId);
          publishActive();
        },
      };
    },
    [flow, patchView],
  );

  const begin = useCallback((id: string, plan: NodeFlowGroupExecutionPlan): GroupRunState => {
    const state: GroupRunState = {
      cancelRequested: false,
      abort: new AbortController(),
      activeNodeIds: new Set(),
      confirmedTotalMicroUsd: plan.totalMicroUsd,
      totalCount: plan.steps.length,
      completedCount: 0,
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

  /**
   * An unexpected throw must never leave the group stuck in "running" (the dialog would offer only
   * Stop, forever) nor escape as an unhandled rejection: end the run as failed and say so.
   */
  const failUnexpectedly = useCallback(
    (id: string, state: GroupRunState, error: unknown) => {
      state.activeNodeIds.clear();
      patchView(id, (current) => ({
        ...current,
        phase: "failed",
        activeNodeIds: [],
        failedNodeId: null,
        failedNodeIds: [],
        confirmedTotalMicroUsd: state.confirmedTotalMicroUsd,
      }));
      toast.error(
        error instanceof Error && error.message ? error.message : t("groupExecution.failed"),
      );
    },
    [patchView, t],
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
    const state = begin(groupId, current);
    patchView(groupId, () => ({
      ...IDLE_VIEW,
      phase: "running",
      totalCount: current.steps.length,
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
    } catch (error) {
      failUnexpectedly(groupId, state, error);
    } finally {
      finishRun(groupId, state);
    }
  }, [
    applyResult,
    availableMicroUsd,
    begin,
    billingEnabled,
    createDeps,
    failUnexpectedly,
    finishRun,
    flow,
    groupId,
    otherOwnedActive,
    patchView,
  ]);

  const retry = useCallback(async () => {
    if (!groupId || runs.current.has(groupId)) return;
    const ownedActiveNodeIds = otherOwnedActive(groupId);
    // Recover everything that failed or stayed unconfirmed in one pass, including unknown
    // submissions left over from an earlier session (no failed-run view to carry them).
    const document = flow.readDocument();
    const live = planNodeFlowGroupExecution(document, groupId, {
      availableMicroUsd,
      billingEnabled,
      ownedActiveNodeIds,
    });
    const recoveryIds = live
      ? collectNodeFlowGroupExecutionRecoveryNodeIds(live, view.failedNodeIds)
      : [];
    const validFailedNodeId =
      view.failedNodeId &&
      live?.steps.some(
        (step) =>
          step.nodeId === view.failedNodeId &&
          step.runStatus !== "succeeded" &&
          step.runStatus !== "active",
      )
        ? view.failedNodeId
        : null;
    const failedNodeId = validFailedNodeId ?? recoveryIds[0] ?? null;
    if (!failedNodeId) {
      if (view.failedNodeId) {
        patchView(groupId, (currentView) => ({
          ...currentView,
          failedNodeId: null,
          failedNodeIds: [],
        }));
        toast.error(t("groupExecution.blocked"));
      }
      return;
    }
    const current = planNodeFlowGroupExecution(document, groupId, {
      availableMicroUsd,
      billingEnabled,
      retryNodeId: failedNodeId,
      retryNodeIds: recoveryIds,
      ownedActiveNodeIds,
    });
    if (!current?.steps.some((step) => step.nodeId === failedNodeId)) {
      patchView(groupId, (currentView) => ({
        ...currentView,
        failedNodeId: null,
        failedNodeIds: [],
      }));
      toast.error(t("groupExecution.blocked"));
      return;
    }
    if (!current?.canRun || (billingEnabled && current.totalMicroUsd === null)) {
      if (current && !current.canRun) toast.error(t("groupExecution.blocked"));
      return;
    }
    const state = begin(groupId, current);
    patchView(groupId, () => ({
      ...IDLE_VIEW,
      phase: "running",
      activeNodeIds: [],
      failedNodeId: null,
      totalCount: current.steps.length,
      confirmedTotalMicroUsd: current.totalMicroUsd,
    }));
    // One pass over the whole plan: completed members are skipped, every failed member is retried
    // in parallel, and only the members of that failed run may recover an unknown submission.
    const options = {
      limiter: limiter.current ?? undefined,
      signal: state.abort.signal,
      recoverUnknownNodeIds: new Set([failedNodeId, ...recoveryIds]),
    };
    try {
      applyResult(
        groupId,
        await runNodeFlowGroupExecution(current, createDeps(groupId, state), options),
      );
    } catch (error) {
      failUnexpectedly(groupId, state, error);
    } finally {
      finishRun(groupId, state);
    }
  }, [
    applyResult,
    availableMicroUsd,
    begin,
    billingEnabled,
    createDeps,
    failUnexpectedly,
    finishRun,
    flow,
    groupId,
    otherOwnedActive,
    patchView,
    t,
    view.failedNodeId,
    view.failedNodeIds,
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
        const phase = current[target]?.phase;
        // A run that failed while its dialog was closed must still offer its failed steps and the
        // retry when the dialog is opened again.
        if (!phase || phase === "failed" || phase === "timedOut") return current;
        const rest = { ...current };
        delete rest[target];
        return rest;
      });
    },
    [groupId],
  );

  const runningProgress = useMemo(() => {
    const progress: Record<string, { done: number; total: number }> = {};
    for (const [id, item] of Object.entries(views)) {
      if (item.phase === "running") {
        progress[id] = { done: item.completedCount, total: item.totalCount };
      }
    }
    return progress;
  }, [views]);

  return { plan, ownedActiveNodeIds, view, runningProgress, start, retry, cancel, reset };
}
