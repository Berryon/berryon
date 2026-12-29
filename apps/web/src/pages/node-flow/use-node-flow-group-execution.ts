import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { refreshDesktopBalance } from "@/lib/desktop-account";
import { getNodeFlowRun } from "@/lib/node-flow";
import {
  checkNodeFlowGroupStep,
  collectNodeFlowGroupExecutionRecoveryNodeIds,
  isNodeFlowGroupExecutionNodeDone,
  type NodeFlowExecutionTarget,
  type NodeFlowGroupExecutionPlan,
  type NodeFlowGroupExecutionStep,
  type NodeFlowRequote,
  planNodeFlowGroupExecution,
  previewNodeFlowGroupStep,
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
import { usePricingTariffVersion } from "@/lib/pricing-tariffs-client";
import type { useNodeFlow } from "./use-node-flow";

type NodeFlowController = Pick<
  ReturnType<typeof useNodeFlow>,
  "document" | "readDocument" | "run" | "cancel"
>;

export interface NodeFlowGroupExecutionArgs {
  flow: NodeFlowController;
  groupId: string | null;
  target?: NodeFlowExecutionTarget;
  onReconfirm?: (groupId: string) => void;
  onResult?: (result: NodeFlowGroupExecutionRunnerResult) => void;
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
  paused: boolean;
  requotes: Map<string, NodeFlowRequote>;
  submitted: Set<string>;
  cancellations: Map<string, ReturnType<NodeFlowController["cancel"]>>;
  abort: AbortController;
  activeNodeIds: Set<string>;
  confirmedTotalMicroUsd: number | null;
  totalCount: number;
  completedCount: number;
}

/**
 * OR06 adapts the pure group runner to guarded flow.run. Submit only after preflight approval.
 * readDocument supplies live status when React state lags. Concurrent groups maintain separate
 * views and cancellation state but share one submission limiter.
 */
export function useNodeFlowGroupExecution({
  flow,
  groupId,
  target,
  onReconfirm,
  onResult,
  availableMicroUsd,
  billingEnabled = true,
}: NodeFlowGroupExecutionArgs): NodeFlowGroupExecutionController {
  const { t } = useTranslation("nodeFlow");
  const tariffVersion = usePricingTariffVersion();
  const queryClient = useQueryClient();
  const [views, setViews] = useState<Record<string, NodeFlowGroupExecutionView>>({});
  const runs = useRef(new Map<string, GroupRunState>());
  const limiter = useRef<NodeFlowConcurrencyLimiter | null>(null);
  limiter.current ??= createNodeFlowConcurrencyLimiter(NODE_FLOW_GROUP_EXECUTION_CONCURRENCY);

  const adHoc = target && target.id === groupId ? target : undefined;

  const view = (groupId ? views[groupId] : undefined) ?? IDLE_VIEW;

  const ownedActiveNodeIds = useMemo(() => {
    const owned = new Set<string>();
    for (const [id, other] of Object.entries(views)) {
      if (id === groupId || other.phase !== "running") continue;
      for (const nodeId of other.activeNodeIds) owned.add(nodeId);
    }
    return owned;
  }, [groupId, views]);

  const plan = useMemo(() => {
    void tariffVersion;
    return groupId
      ? planNodeFlowGroupExecution(flow.document, adHoc ?? groupId, {
          availableMicroUsd,
          requotes: view.requotes,
          billingEnabled,
          ownedActiveNodeIds,
        })
      : null;
  }, [
    availableMicroUsd,
    billingEnabled,
    flow.document,
    groupId,
    adHoc,
    ownedActiveNodeIds,
    tariffVersion,
    view.requotes,
  ]);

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
        requotes: state?.requotes,
        activeNodeIds: [],
        failedNodeId: result.retryNodeId,
        failedNodeIds: result.failedNodeIds,
        cancelUnavailableNodeIds: result.steps
          .filter((step) => step.result === "cancelUnavailable")
          .map((step) => step.nodeId),
        cancelRequestedNodeIds: result.steps
          .filter((step) => step.result === "cancelRequested")
          .map((step) => step.nodeId),
        blockedNodeIds: result.steps
          .filter((step) => step.result === "blocked")
          .map((step) => step.nodeId),
        completedCount: state?.completedCount ?? 0,
        totalCount: state?.totalCount ?? 0,
        confirmedTotalMicroUsd: state?.confirmedTotalMicroUsd ?? null,
      }));
      onResult?.(result);
      if (adHoc) return;
      if (result.outcome === "completed") toast.success(t("groupExecution.done"));
      else if (result.outcome === "changed") {
        onReconfirm?.(id);
        toast.info(t(billingEnabled ? "groupExecution.changed" : "groupExecution.inputsChanged"));
      } else if (result.outcome === "stopped") toast.info(t("groupExecution.stopped"));
      else if (result.outcome === "cancelled") toast.info(t("groupExecution.cancelled"));
      else if (result.outcome === "timedOut") toast.error(t("groupExecution.timeout"));
      else toast.error(t("groupExecution.failed"));
    },
    [adHoc, billingEnabled, patchView, t, onReconfirm, onResult],
  );

  const createDeps = useCallback(
    (id: string, state: GroupRunState): NodeFlowGroupExecutionRunnerDeps => {
      const publishActive = () =>
        patchView(id, (current) => ({
          ...current,
          activeNodeIds: [...state.activeNodeIds],
          completedCount: state.completedCount,
        }));
      const completedRuns = new Map<string, string>();
      // Group controls may disappear while the runner is in the background or awaiting a save.
      const validate = (
        document: ReturnType<typeof flow.readDocument>,
        step: NodeFlowGroupExecutionStep,
      ) => {
        const group = adHoc ?? document.groups?.find((group) => group.id === id);
        if (
          !group?.nodeIds.includes(step.nodeId) ||
          step.upstreamNodeIds.some((source) => !group.nodeIds.includes(source))
        )
          return "missing";
        return checkNodeFlowGroupStep(document, step, billingEnabled, adHoc);
      };
      const checkStep = (step: NodeFlowGroupExecutionStep) => {
        if (state.paused) return "changed";
        const document = flow.readDocument();
        const issue = validate(document, step);
        if (
          !issue &&
          step.pendingSourceIds.some(
            (source) => completedRuns.get(source) !== getNodeFlowRun(document, source)?.id,
          )
        ) {
          state.paused = true;
          return "changed";
        }
        if (issue === "changed") state.paused = true;
        return issue;
      };
      return {
        checkStep,
        stopResult: async (nodeId) => {
          if (!state.submitted.has(nodeId)) {
            return getNodeFlowRun(flow.readDocument(), nodeId)?.status === "unknown"
              ? "cancelUnavailable"
              : "cancelled";
          }
          const result = await (state.cancellations.get(nodeId) ?? flow.cancel(nodeId));
          if (result === "unavailable" || result === "failed") return "cancelUnavailable";
          return result === "requested" ? "cancelRequested" : "cancelled";
        },
        run: async (nodeId, step) => {
          state.activeNodeIds.add(nodeId);
          publishActive();
          const outcome = await flow.run(nodeId, {
            signal: state.abort.signal,
            approvedMicroUsd: billingEnabled ? (step.microUsd ?? undefined) : undefined,
            requoteRunId: step.requoteRunId,
            check: () => checkStep(step),
          });
          if (outcome.status === "submitted") state.submitted.add(nodeId);
          if (outcome.runId || outcome.errorCode === "QUOTE_CHANGED") state.requotes.delete(nodeId);
          if (billingEnabled && outcome.errorCode === "QUOTE_CHANGED") {
            state.paused = true;
            const document = flow.readDocument();
            const node = document.nodes.find((item) => item.id === nodeId);
            // The response only prices the submitted inputs. Recheck the live document
            // before attaching that price, including upstream media resolved during the run.
            const quote = node && previewNodeFlowGroupStep(document, node);
            if (quote && outcome.quoteMicroUsd !== undefined && !validate(document, step)) {
              state.requotes.set(nodeId, {
                signature: quote.signature,
                localMicroUsd: quote.microUsd,
                runId: outcome.runId,
                microUsd: outcome.quoteMicroUsd,
                previousMicroUsd: step.microUsd ?? undefined,
              });
            }
          }
          return outcome;
        },
        getRunId: (nodeId) => getNodeFlowRun(flow.readDocument(), nodeId)?.id ?? null,
        getStatus: (nodeId) => readNodeFlowGroupExecutionRunStatus(flow.readDocument(), nodeId),
        isComplete: (nodeId) =>
          isNodeFlowGroupExecutionNodeDone(flow.readDocument(), nodeId, adHoc),
        sleep: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
        isCancelled: () => state.cancelRequested,
        onStep: (update) => {
          if (update.result === "succeeded" || update.result === "skipped") {
            state.completedCount += 1;
            const run = getNodeFlowRun(flow.readDocument(), update.nodeId);
            if (run) completedRuns.set(update.nodeId, run.id);
          }
          // A finished step is no longer in flight (it keeps its slot only while polling).
          state.activeNodeIds.delete(update.nodeId);
          publishActive();
        },
      };
    },
    [adHoc, billingEnabled, flow, patchView],
  );

  const begin = useCallback(
    (id: string, plan: NodeFlowGroupExecutionPlan): GroupRunState => {
      const state: GroupRunState = {
        cancelRequested: false,
        paused: false,
        requotes: new Map(view.requotes),
        submitted: new Set(),
        cancellations: new Map(),
        abort: new AbortController(),
        activeNodeIds: new Set(),
        confirmedTotalMicroUsd: plan.totalMicroUsd,
        totalCount: plan.steps.length,
        completedCount: 0,
      };
      runs.current.set(id, state);
      return state;
    },
    [view.requotes],
  );

  const finishRun = useCallback(
    (id: string, state: GroupRunState) => {
      if (runs.current.get(id) === state) runs.current.delete(id);
      void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
      refreshDesktopBalance();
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

  const matchesConfirmation = useCallback(
    (current: NodeFlowGroupExecutionPlan) => {
      if (
        plan &&
        plan.steps.length === current.steps.length &&
        (!billingEnabled || plan.totalMicroUsd === current.totalMicroUsd) &&
        plan.steps.every((step, index) => {
          const next = current.steps[index];
          return (
            step.nodeId === next.nodeId &&
            step.signature === next.signature &&
            step.requoteRunId === next.requoteRunId &&
            (!billingEnabled || step.microUsd === next.microUsd) &&
            (step.runStatus === "succeeded") === (next.runStatus === "succeeded")
          );
        })
      )
        return true;
      patchView(current.groupId, () => ({
        ...IDLE_VIEW,
        phase: "changed",
        confirmedTotalMicroUsd: plan?.totalMicroUsd ?? null,
        requotes: view.requotes,
      }));
      return false;
    },
    [billingEnabled, plan, patchView, view.requotes],
  );

  const start = useCallback(async () => {
    if (!groupId || runs.current.has(groupId)) return;
    // Re-plan against the freshly applied document so a stale preflight cannot start a run that
    // just became blocked (or revive a member that finished while the dialog was open).
    const current = planNodeFlowGroupExecution(flow.readDocument(), adHoc ?? groupId, {
      availableMicroUsd,
      requotes: view.requotes,
      billingEnabled,
      ownedActiveNodeIds: otherOwnedActive(groupId),
    });
    if (!current?.canRun || (billingEnabled && current.totalMicroUsd === null)) return;
    if (!matchesConfirmation(current)) return;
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
    adHoc,
    otherOwnedActive,
    matchesConfirmation,
    view.requotes,
    patchView,
  ]);

  const retry = useCallback(async () => {
    if (!groupId || runs.current.has(groupId)) return;
    const ownedActiveNodeIds = otherOwnedActive(groupId);
    // Recover everything that failed or stayed unconfirmed in one pass, including unknown
    // submissions left over from an earlier session (no failed-run view to carry them).
    const document = flow.readDocument();
    const live = planNodeFlowGroupExecution(document, adHoc ?? groupId, {
      availableMicroUsd,
      requotes: view.requotes,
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
    const current = planNodeFlowGroupExecution(document, adHoc ?? groupId, {
      availableMicroUsd,
      requotes: view.requotes,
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
    if (!matchesConfirmation(current)) return;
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
    adHoc,
    otherOwnedActive,
    matchesConfirmation,
    view.requotes,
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
    for (const nodeId of state.activeNodeIds) {
      if (state.submitted.has(nodeId) && !state.cancellations.has(nodeId)) {
        state.cancellations.set(nodeId, flow.cancel(nodeId));
      }
    }
    await Promise.all(state.cancellations.values());
  }, [flow, groupId]);

  const reset = useCallback(
    (id?: string | null) => {
      const target = id ?? groupId;
      if (!target || runs.current.has(target)) return;
      setViews((current) => {
        const phase = current[target]?.phase;
        // A run that failed while its dialog was closed must still offer its failed steps and the
        // retry when the dialog is opened again.
        if (
          !phase ||
          phase === "failed" ||
          phase === "timedOut" ||
          phase === "changed" ||
          phase === "stopped"
        )
          return current;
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
