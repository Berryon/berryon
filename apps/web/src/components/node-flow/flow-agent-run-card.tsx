import {
  type FlowRunView,
  flowRunActive,
  flowRunCanContinue,
  type NodeFlowDocument,
} from "@repo/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Shimmer } from "@/components/ui/shimmer";
import { getApiKeyCopy, getDesktopAiNeed } from "@/lib/api-keys";
import { useCostLabel } from "@/lib/billing-display";
import {
  type FlowAgentItemState,
  flowAgentItem,
  flowAgentServerItems,
} from "@/lib/flow-agent-steps";
import { findChangedFlowAgentNodes } from "@/lib/node-flow-agent-graph";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { FlowAgentReport } from "./flow-agent-report";
import {
  FlowAgentBalanceCard,
  FlowAgentCard,
  FlowAgentCardButton,
  FlowAgentNote,
  FlowAgentSteps,
} from "./flow-agent-steps-card";

export function flowAgentRunFailed(run: Pick<FlowAgentRunController, "request" | "view">) {
  return !!run.request && (run.view.phase === "failed" || run.view.phase === "timedOut");
}

export function FlowAgentRunCard({
  run,
  document,
  disabled,
  working,
  reported,
  failureShown = false,
  onContinue,
  onLocate,
}: {
  run: FlowAgentRunController;
  document: NodeFlowDocument;
  disabled: boolean;
  working?: boolean;
  reported?: ReadonlySet<string>;
  failureShown?: boolean;
  onContinue?: (id: string) => void;
  onLocate?: (nodeId: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const costLabel = useCostLabel();
  const progressTitle = useProgressTitle();
  const { request, plan, view, running, billingEnabled } = run;
  if (!request || !plan || run.serverRuns?.some(flowRunActive)) {
    const runs =
      run.serverRuns?.filter(
        (item, index) =>
          !reported?.has(item.id) &&
          (flowRunActive(item) ||
            (!item.agent?.continued && flowRunCanContinue(item.status, item.agent?.followUp)) ||
            (index === 0 && (item.status === "review" || item.status === "stopped"))),
      ) ?? [];
    return (
      <>
        {runs.map((item) =>
          flowRunActive(item) ? (
            <ServerProgress
              key={item.id}
              item={item}
              document={document}
              stop={run.stop}
              available={run.availableMicroUsd}
              billingEnabled={billingEnabled}
              onLocate={onLocate}
            />
          ) : (
            <FlowAgentServerReport
              key={item.id}
              item={item}
              document={document}
              busy={disabled || working || run.waiting || running}
              onContinue={onContinue}
              onLocate={onLocate}
            />
          ),
        )}
      </>
    );
  }

  const { phase } = view;
  const failed = flowAgentRunFailed(run) && !running;
  if (failed && failureShown) return null;
  const pending = plan.steps.filter((step) => step.runStatus !== "succeeded");
  const itemState = (nodeId: string): FlowAgentItemState => {
    if (view.activeNodeIds.includes(nodeId)) return "active";
    if (view.failedNodeIds.includes(nodeId)) return "failed";
    if (view.blockedNodeIds.includes(nodeId)) return "skipped";
    if (!pending.some((step) => step.nodeId === nodeId)) return "done";
    return running ? "queued" : "pending";
  };
  const shown = running || failed ? plan.steps : pending;
  const steps = (
    <FlowAgentSteps
      document={document}
      compact={!failed && (!running || run.starting)}
      items={shown.map(({ nodeId, title }) =>
        flowAgentItem(document, nodeId, itemState(nodeId), { title }),
      )}
      onLocate={onLocate}
    />
  );
  const label = t("flowAgent.run.title");

  if (running && !run.starting) {
    const total = view.totalCount || shown.length;
    return (
      <FlowAgentCard
        label={label}
        title={progressTitle(
          view.completedCount,
          total,
          billingEnabled ? view.confirmedTotalMicroUsd : null,
        )}
        active
        progress={{ done: view.completedCount, total }}
        action={
          <FlowAgentCardButton onClick={() => void run.cancel()}>
            {t("groupExecution.stop")}
          </FlowAgentCardButton>
        }
      >
        {steps}
      </FlowAgentCard>
    );
  }

  const price = billingEnabled && plan.totalMicroUsd !== null ? costLabel(plan.totalMicroUsd) : "";
  const priced = !billingEnabled || plan.totalMicroUsd !== null;
  const unaffordable = plan.reasons?.includes("insufficientBalance") || run.problem === "balance";
  const stale =
    !!request.proposal && !!findChangedFlowAgentNodes(document, request.proposal.expectedRevisions);
  const pressable = !stale && !disabled && !working && priced;
  let note: ReactNode = null;
  if (
    billingEnabled &&
    unaffordable &&
    !run.held &&
    !stale &&
    !run.starting &&
    !run.waiting &&
    plan.totalMicroUsd !== null &&
    run.problem !== "changed"
  ) {
    return (
      <FlowAgentBalanceCard
        remaining={plan.totalMicroUsd}
        available={run.availableMicroUsd}
        onRecharge={run.recharge}
        onCancel={run.dismiss}
        disabled={disabled || !!working}
      />
    );
  }
  if (run.problem === "unconfirmed") note = t("groupExecution.unconfirmed");
  else if (stale) note = t("flowAgent.run.changed");
  else if (run.problem === "changed") note = t("flowAgent.run.recheck");
  else if (phase === "changed")
    note = t(billingEnabled ? "groupExecution.changed" : "groupExecution.inputsChanged");
  else if (failed) note = t("flowAgent.run.failed");
  else if (phase === "stopped") note = t("groupExecution.stopped");
  else if (!plan.canRun || !priced) note = t("flowAgent.run.blocked");

  let primary: ReactNode = null;
  if (run.held && !run.starting) {
    if (!disabled && !working)
      primary = (
        <FlowAgentCardButton primary onClick={() => void run.approve()}>
          {t("flowAgent.run.retry")}
        </FlowAgentCardButton>
      );
  } else if (run.starting || run.waiting)
    primary = (
      <Shimmer role="status" className="text-xs text-muted-foreground">
        {t(run.starting ? "flowAgent.run.starting" : "flowAgent.run.syncing")}
      </Shimmer>
    );
  else if (pressable && failed)
    primary = (
      <FlowAgentCardButton primary onClick={() => void run.retry()}>
        {t("flowAgent.run.retry")}
      </FlowAgentCardButton>
    );
  else if (pressable && plan.canRun)
    primary = (
      <FlowAgentCardButton primary onClick={() => void run.approve()}>
        {t("flowAgent.run.approve", { cost: price }).trim()}
      </FlowAgentCardButton>
    );

  return (
    <FlowAgentCard
      label={label}
      title={t(failed ? "flowAgent.run.failedTitle" : "flowAgent.run.title")}
      footer={
        <>
          {note ? <FlowAgentNote alert>{note}</FlowAgentNote> : null}
          {!billingEnabled && !note ? (
            <FlowAgentNote>{t("flowAgent.run.providerHint")}</FlowAgentNote>
          ) : null}
          <div className="mt-2 flex min-h-8 items-center justify-end gap-1.5">
            {run.held || run.starting ? null : (
              <FlowAgentCardButton onClick={run.dismiss}>
                {t("flowAgent.run.dismiss")}
              </FlowAgentCardButton>
            )}
            {primary}
          </div>
        </>
      }
    >
      {steps}
    </FlowAgentCard>
  );
}

function useProgressTitle() {
  const { t } = useTranslation("nodeFlow");
  const costLabel = useCostLabel();
  return (done: number, total: number, amount?: number | null) => {
    const cost = amount == null ? "" : costLabel(amount).replace(/(\.\d{2})0$/, "$1");
    return cost
      ? t("flowAgent.run.pricedProgress", { done, total, cost })
      : t("flowAgent.run.progress", { done, total });
  };
}

function ServerProgress({
  item,
  document,
  stop,
  available,
  billingEnabled,
  onLocate,
}: {
  item: FlowRunView;
  document: NodeFlowDocument;
  stop: (id: string) => void;
  available?: number;
  billingEnabled: boolean;
  onLocate?: (nodeId: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const progressTitle = useProgressTitle();
  const items = flowAgentServerItems(document, item);
  const progress = {
    done: items.filter(({ state }) => state === "done").length,
    total: items.length,
  };
  const stopping = item.status === "stopping";
  if (!stopping && billingEnabled && item.reason === "INSUFFICIENT_BALANCE") {
    const finished = items.filter((i) => i.state === "done");
    return (
      <FlowAgentBalanceCard
        paused
        remaining={
          item.remainingMicroUsd ??
          item.steps.reduce((left, step) => left - (step.charged ?? step.reserved ?? 0), item.total)
        }
        available={available}
        done={progress.done}
        total={progress.total}
        finished={finished}
        onLocate={onLocate}
        onRecharge={() => openRechargeDialog("insufficient_balance")}
        onCancel={() => stop(item.id)}
      />
    );
  }
  return (
    <FlowAgentCard
      label={t("flowAgent.run.title")}
      title={
        stopping
          ? t("flowAgent.run.stopping")
          : progressTitle(progress.done, progress.total, billingEnabled ? item.total : null)
      }
      active
      progress={progress}
      action={
        stopping ? null : (
          <FlowAgentCardButton onClick={() => stop(item.id)}>
            {t("groupExecution.stop")}
          </FlowAgentCardButton>
        )
      }
    >
      <FlowAgentSteps document={document} items={items} onLocate={onLocate} />
    </FlowAgentCard>
  );
}

const PHASE_RESULTS = {
  succeeded: "succeeded",
  partial: "succeeded",
  skipped: "succeeded",
  failed: "failed",
} as const;

export function FlowAgentServerReport({
  item,
  document,
  busy,
  onContinue,
  onLocate,
}: {
  item: FlowRunView;
  document: NodeFlowDocument;
  busy?: boolean;
  onContinue?: (id: string) => void;
  onLocate?: (nodeId: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const paused = {
    INSUFFICIENT_BALANCE: "flowAgent.run.balance",
    FLOW_CHANGED: "flowAgent.run.changed",
    MODEL_RETIRED: "modelRetired",
  } as const;
  let note: string | undefined;
  const need = item.status === "review" ? getDesktopAiNeed(item.reason) : null;
  if (need) note = getApiKeyCopy(need).message;
  else if (item.status === "review")
    note = t(paused[item.reason as keyof typeof paused] ?? "flowAgent.run.blocked");
  if (item.status === "stopped") note = t("flowAgent.runStatus.cancelled");
  const next = !item.agent?.continued && flowRunCanContinue(item.status, item.agent?.followUp);
  return (
    <FlowAgentReport
      document={document}
      run={item}
      nodes={item.steps.map(({ nodeId, phase, errorCode }) => ({
        nodeId,
        title: item.agent?.titles[nodeId] ?? "",
        result: PHASE_RESULTS[phase as keyof typeof PHASE_RESULTS] ?? "not_started",
        ...(errorCode && { error: errorCode === "MODEL_RETIRED" ? t("modelRetired") : errorCode }),
      }))}
      note={note}
      need={need}
      onLocate={onLocate}
      action={
        next && !busy ? (
          <FlowAgentCardButton primary onClick={() => onContinue?.(item.id)}>
            {t(item.status === "completed" ? "flowAgent.run.continue" : "flowAgent.run.retry")}
          </FlowAgentCardButton>
        ) : null
      }
    />
  );
}
