import { type FlowRunView, isFlowAudio, type NodeFlowDocument } from "@repo/shared";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { getApiKeyCopy, getDesktopAiNeed } from "@/lib/api-keys";
import { useCostLabel } from "@/lib/billing-display";
import { selectDesktopCloud, useDesktopAccountStore } from "@/lib/desktop-account";
import {
  collectNodeFlowGroupExecutionRecoveryNodeIds,
  type NodeFlowGroupExecutionPlan,
  type NodeFlowGroupExecutionReason,
  type NodeFlowGroupExecutionRunStatus,
  planNodeFlowGroupExecution,
} from "@/lib/node-flow-group-execution";
import type {
  NodeFlowGroupExecutionPhase,
  NodeFlowGroupExecutionView,
} from "@/lib/node-flow-group-execution-runner";
import { usePricingTariffVersion } from "@/lib/pricing-tariffs-client";

const REASON_KEYS: Record<NodeFlowGroupExecutionReason, string> = {
  empty: "groupExecution.empty",
  emptyPrompt: "groupExecution.emptyPrompt",
  promptTooLong: "groupExecution.promptTooLong",
  unsupportedInputType: "groupExecution.unsupportedInputType",
  missingReference: "groupExecution.missingReference",
  nodeRunning: "groupExecution.nodeRunning",
  otherNodeRunning: "groupExecution.otherNodeRunning",
  nodeUnknown: "groupExecution.nodeUnknown",
  cycle: "groupExecution.cycle",
  nothingToRun: "groupExecution.nothingToRun",
  modelRetired: "modelRetired",
  unknownCost: "groupExecution.unknownCostReason",
  insufficientBalance: "groupExecution.insufficientBalance",
};

const STATUS_KEYS: Record<NodeFlowGroupExecutionRunStatus, string | null> = {
  idle: null,
  active: "groupExecution.status.active",
  succeeded: "groupExecution.status.succeeded",
  failed: "groupExecution.status.failed",
  unknown: "groupExecution.status.unknown",
};

const PHASE_KEYS: Partial<Record<NodeFlowGroupExecutionPhase, string>> = {
  running: "groupExecution.running",
  changed: "groupExecution.changed",
  stopped: "groupExecution.stopped",
  completed: "groupExecution.done",
  failed: "groupExecution.failed",
  timedOut: "groupExecution.timeout",
  cancelled: "groupExecution.cancelled",
};

const IDLE_STATE: NodeFlowGroupExecutionView = {
  phase: "idle",
  activeNodeIds: [],
  failedNodeId: null,
  failedNodeIds: [],
  blockedNodeIds: [],
  completedCount: 0,
  totalCount: 0,
  confirmedTotalMicroUsd: null,
};

interface NodeFlowGroupExecutionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string | null;
  document: NodeFlowDocument;
  /** Live balance used for the preflight affordability reason; omitted while still loading. */
  availableMicroUsd?: number;
  billingEnabled?: boolean;
  /** Nodes owned by other groups' in-flight runs; their activity must not block this group. */
  ownedActiveNodeIds?: ReadonlySet<string>;
  /** Runner phase handed over by the page hook. */
  execution?: NodeFlowGroupExecutionView;
  server?: boolean;
  serverRun?: FlowRunView;
  onConfirm?: () => void;
  onRetry?: () => void;
  /** Stops the run and everything in flight. Closing the dialog never calls this. */
  onCancel?: () => void;
  disabled?: boolean;
}

/**
 * OR06 preflight: dependency-ordered member list, per-node run status and the exact pending cost
 * before a group run starts. The dialog never submits a generation by itself; the page hook
 * owns the paid runner and only runs after the user confirms here.
 */
export function NodeFlowGroupExecutionDialog({
  open,
  onOpenChange,
  groupId,
  document,
  availableMicroUsd,
  billingEnabled = true,
  ownedActiveNodeIds,
  execution = IDLE_STATE,
  server,
  serverRun,
  onConfirm,
  onRetry,
  onCancel,
  disabled = false,
}: NodeFlowGroupExecutionDialogProps) {
  const { t } = useTranslation("nodeFlow");
  const costLabel = useCostLabel();
  const desktopCloud = useDesktopAccountStore(selectDesktopCloud);
  const tariffVersion = usePricingTariffVersion();
  const plan = useMemo(
    () =>
      groupId && tariffVersion >= 0
        ? planNodeFlowGroupExecution(document, groupId, {
            availableMicroUsd,
            requotes: execution.requotes,
            billingEnabled,
            ownedActiveNodeIds,
          })
        : null,
    [
      availableMicroUsd,
      billingEnabled,
      document,
      groupId,
      ownedActiveNodeIds,
      execution.requotes,
      tariffVersion,
    ],
  );
  // One-click recovery covers failed steps and unconfirmed (unknown) submissions together: the
  // regular run path reuses an unknown submission's frozen key, so rerunning it never double-charges.
  const recoveryNodeIds = useMemo(
    () => (plan ? collectNodeFlowGroupExecutionRecoveryNodeIds(plan, execution.failedNodeIds) : []),
    [execution.failedNodeIds, plan],
  );
  const hasUnknownStep = plan?.steps.some((step) => step.runStatus === "unknown") ?? false;
  const failedRunNodeId = execution.failedNodeId;
  const validFailedRunNodeId =
    failedRunNodeId &&
    plan?.steps.some(
      (step) =>
        step.nodeId === failedRunNodeId &&
        step.runStatus !== "succeeded" &&
        step.runStatus !== "active",
    )
      ? failedRunNodeId
      : null;
  const recoveryNodeId = validFailedRunNodeId ?? recoveryNodeIds[0] ?? null;
  const retryPlan = useMemo(
    () =>
      groupId &&
      recoveryNodeId &&
      tariffVersion >= 0 &&
      (Boolean(failedRunNodeId) || hasUnknownStep)
        ? planNodeFlowGroupExecution(document, groupId, {
            availableMicroUsd,
            requotes: execution.requotes,
            billingEnabled,
            retryNodeId: recoveryNodeId,
            retryNodeIds: recoveryNodeIds,
            ownedActiveNodeIds,
          })
        : null,
    [
      availableMicroUsd,
      billingEnabled,
      document,
      failedRunNodeId,
      execution.requotes,
      groupId,
      hasUnknownStep,
      ownedActiveNodeIds,
      recoveryNodeId,
      recoveryNodeIds,
      tariffVersion,
    ],
  );
  const pausedNeed = getDesktopAiNeed(serverRun?.reason);
  const phase = execution.phase;
  const running = phase === "running";
  // Preflight blockers describe whether a run may start; they go stale as soon as it starts (e.g.
  // the running member turns into a `nodeRunning` reason). Restore them for reconfirmation.
  const showPreflight = phase === "idle" || phase === "changed" || phase === "stopped";
  const skippedCount = plan?.steps.filter((step) => step.runStatus === "succeeded").length ?? 0;
  const failedStep = plan?.steps.find((step) => step.nodeId === execution.failedNodeId) ?? null;
  const failedNotStarted = phase === "failed" && failedStep?.runStatus === "idle";
  const canConfirm =
    !!plan &&
    plan.canRun &&
    (!billingEnabled || plan.totalMicroUsd !== null) &&
    !!onConfirm &&
    !disabled &&
    showPreflight;
  const failedRun = (phase === "failed" || phase === "timedOut") && Boolean(recoveryNodeId);
  // A failed run offers "retry"; otherwise unknown submissions (left over from an earlier session or
  // a stopped run) offer "recover and run" instead of leaving the group blocked.
  const canRetry =
    !(server && hasUnknownStep) &&
    !running &&
    (failedRun || hasUnknownStep) &&
    !!onRetry &&
    !disabled &&
    Boolean(retryPlan?.canRun);
  const phaseCopy =
    !billingEnabled && phase === "changed" ? "groupExecution.inputsChanged" : PHASE_KEYS[phase];
  const work = (retryPlan ?? plan)?.work;
  // Once confirmed, keep showing the amount the user approved instead of the shrinking remainder.
  const totalMicroUsd =
    showPreflight || canRetry
      ? ((retryPlan ?? plan)?.totalMicroUsd ?? null)
      : (execution.confirmedTotalMicroUsd ?? null);

  const stepTrailingCopy = (step: NodeFlowGroupExecutionPlan["steps"][number]) => {
    const phaseOnServer = serverRun?.steps.find((s) => s.nodeId === step.nodeId)?.phase;
    if (
      running &&
      (phaseOnServer === "succeeded" || phaseOnServer === "partial" || phaseOnServer === "skipped")
    )
      return t("groupExecution.status.succeeded");
    if (running && phaseOnServer === "failed") return t("groupExecution.status.failed");
    if (execution.cancelUnavailableNodeIds?.includes(step.nodeId))
      return t("groupExecution.cancelUnavailable");
    if (execution.cancelRequestedNodeIds?.includes(step.nodeId)) return t("cancelRequested");
    if (execution.blockedNodeIds.includes(step.nodeId)) return t("groupExecution.status.blocked");
    const inFlight = execution.activeNodeIds.includes(step.nodeId);
    // While the group runs, only members that have not started yet wait for a free slot or
    // upstream; a failed/unknown member shows its real status immediately.
    if (running && phaseOnServer === "admitted") return t("groupExecution.status.active");
    if (
      running &&
      !inFlight &&
      (step.runStatus === "idle" || phaseOnServer === "waiting" || phaseOnServer === "prepared")
    ) {
      return t("groupExecution.status.queued");
    }
    if (
      billingEnabled &&
      phase === "changed" &&
      step.localMicroUsd !== undefined &&
      step.microUsd !== null
    ) {
      return t("groupExecution.priceChanged", {
        old: costLabel(
          execution.requotes?.get(step.nodeId)?.previousMicroUsd ?? step.localMicroUsd,
        ),
        next: costLabel(step.microUsd),
      });
    }
    const statusKey = STATUS_KEYS[inFlight ? "active" : step.runStatus];
    if (statusKey) return t(statusKey);
    if (!billingEnabled) return null;
    if (step.microUsd === null) return t("groupExecution.unknownCost");
    return t("groupExecution.cost", { cost: costLabel(step.microUsd) });
  };
  const stepClassName = (step: NodeFlowGroupExecutionPlan["steps"][number]) => {
    const active = execution.activeNodeIds.includes(step.nodeId) || step.runStatus === "active";
    const failed = execution.failedNodeIds.includes(step.nodeId);
    return [
      "flex items-center justify-between gap-3 rounded-lg border bg-card/60 px-3 py-2",
      failed ? "border-destructive/60" : "border-border",
      active ? "ring-2 ring-primary/40" : "",
    ].join(" ");
  };

  return (
    <Dialog
      open={open}
      // Closing only hides the dialog: a running group keeps running in the background (the group
      // frame shows its progress) and stays cancellable through "Stop run" or by reopening it.
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md" style={{ zIndex: 320 }}>
        <DialogTitle className="text-base font-semibold">{t("groupExecution.title")}</DialogTitle>
        <DialogDescription className="text-xs">
          {t(billingEnabled ? "groupExecution.hint" : "groupExecution.providerHint")}
          {server && (
            <> {t(running ? "groupExecution.serverRunning" : "groupExecution.serverHint")}</>
          )}
        </DialogDescription>
        {plan ? (
          <div className="mt-3 space-y-3">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate font-medium">{plan.title}</span>
              {billingEnabled && (
                <span className="shrink-0 text-muted-foreground">
                  {totalMicroUsd === null
                    ? t("groupExecution.unknownCost")
                    : t("groupExecution.total", { cost: costLabel(totalMicroUsd) })}
                </span>
              )}
            </div>
            {work && (showPreflight || canRetry) && (
              <p className="text-sm font-medium">{t("groupExecution.work", work)}</p>
            )}
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                {t("groupExecution.order")}
              </p>
              <ol className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                {plan.steps.map((step, index) => (
                  <li
                    key={step.nodeId}
                    aria-current={
                      execution.activeNodeIds.includes(step.nodeId) ? ("step" as const) : undefined
                    }
                    className={stepClassName(step)}
                  >
                    <span className="flex min-w-0 items-center gap-2 text-sm">
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {t("groupExecution.step", { index: index + 1 })}
                      </span>
                      <span className="truncate">{step.title}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {stepTrailingCopy(step)}
                    </span>
                  </li>
                ))}
              </ol>
              {showPreflight && skippedCount > 0 ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  {t("groupExecution.resumeHint", { count: skippedCount })}
                </p>
              ) : null}
            </div>
            {showPreflight && plan.reasons.length > 0 ? (
              <div role="alert" className="rounded-lg border border-destructive/40 p-2.5 text-xs">
                <p className="font-medium">{t("groupExecution.blocked")}</p>
                <ul className="mt-1 list-disc pl-4 text-muted-foreground">
                  {plan.reasons.map((reason) => (
                    <li key={reason}>
                      {t(
                        !billingEnabled && reason === "unknownCost"
                          ? "groupExecution.invalidSettings"
                          : REASON_KEYS[reason],
                      )}
                    </li>
                  ))}
                </ul>
                {desktopCloud && plan.reasons.includes("insufficientBalance") ? (
                  <div className="mt-2 flex">
                    <AddApiKeyButton need="cloudBalance" className="h-7" />
                  </div>
                ) : null}
              </div>
            ) : null}
            {failedNotStarted ? (
              <p role="status" className="text-xs text-destructive">
                {t("groupExecution.notStarted")}
              </p>
            ) : null}
            {billingEnabled &&
              phase === "changed" &&
              execution.confirmedTotalMicroUsd !== null &&
              totalMicroUsd !== null && (
                <p role="alert" className="text-xs">
                  {t("groupExecution.reconfirm", {
                    next: costLabel(totalMicroUsd),
                  })}
                </p>
              )}
            {server && hasUnknownStep && <p role="alert">{t("groupExecution.recoverMember")}</p>}
            {serverRun?.status === "stopping" && (
              <p role="status">{t("groupExecution.stopping")}</p>
            )}
            {serverRun?.status === "review" &&
              (pausedNeed ? (
                <div role="alert" className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="min-w-0 flex-1 basis-48">
                    {getApiKeyCopy(pausedNeed).message}
                  </span>
                  <AddApiKeyButton need={pausedNeed} />
                </div>
              ) : serverRun.reason === "INSUFFICIENT_BALANCE" ? (
                <p role="alert">{t("groupExecution.insufficientBalance")}</p>
              ) : null)}
            {!running &&
              serverRun?.steps.some(
                ({ receipt, attached }) =>
                  !attached &&
                  !!receipt &&
                  (isFlowAudio(receipt) ? !!receipt.media : receipt.status === "succeeded"),
              ) && <p role="status">{t("groupExecution.inHistory")}</p>}
            {serverRun?.status === "partial" && <p role="status">{t("groupExecution.partial")}</p>}
            {phaseCopy ? (
              <p role="status" className="text-xs text-muted-foreground">
                {t(phaseCopy)}
              </p>
            ) : null}
          </div>
        ) : groupId ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("groupExecution.empty")}</p>
        ) : null}
        <DialogFooter className="mt-4 flex-row justify-end gap-2 space-x-0">
          <Button
            type="button"
            variant="ghost"
            disabled={serverRun?.status === "stopping"}
            size="sm"
            onClick={() => {
              if (running) {
                void onCancel?.();
                return;
              }
              onOpenChange(false);
            }}
          >
            {running ? t("groupExecution.stop") : t("cancel")}
          </Button>
          {running ? (
            <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
              {t("groupExecution.runInBackground")}
            </Button>
          ) : canRetry ? (
            <Button type="button" size="sm" onClick={() => void onRetry?.()}>
              {failedRun ? t("groupExecution.retry") : t("groupExecution.recover")}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={!canConfirm}
              onClick={() => {
                if (canConfirm) void onConfirm?.();
              }}
            >
              {t("groupExecution.confirm")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
