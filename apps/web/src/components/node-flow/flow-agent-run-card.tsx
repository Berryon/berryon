import { type FlowRunView, flowRunActive, flowRunCanContinue } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useCostLabel } from "@/lib/billing-display";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";

export function FlowAgentRunCard({
  run,
  disabled,
  working,
  onContinue,
}: {
  working?: boolean;
  onContinue?: (id: string) => void;
  run: FlowAgentRunController;
  disabled: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const costLabel = useCostLabel("approval");
  const { request, plan, view, running, billingEnabled } = run;
  if (!request || !plan || run.serverRuns?.some(flowRunActive)) {
    const runs =
      run.serverRuns?.filter(
        (r, index) =>
          flowRunActive(r) ||
          (!r.agent?.continued && flowRunCanContinue(r.status, r.agent?.followUp)) ||
          (index === 0 && (r.status === "review" || r.status === "stopped")),
      ) ?? [];
    return (
      <>
        {runs.map((r) => (
          <ServerCard
            key={r.id}
            item={r}
            disabled={disabled || working || run.waiting || running}
            stop={run.stop}
            onContinue={onContinue}
          />
        ))}
      </>
    );
  }
  if (run.starting)
    return (
      <p role="status" className="nf-flow-agent-note">
        {t("flowAgent.run.starting")}
      </p>
    );
  const { phase } = view;
  const failed = phase === "failed" || phase === "timedOut";
  const pending = plan.steps.filter((step) => step.runStatus !== "succeeded");
  const total = running ? view.confirmedTotalMicroUsd : plan.totalMicroUsd;
  const priced = !billingEnabled || plan.totalMicroUsd !== null;
  const price = (microUsd: number | null) =>
    billingEnabled && microUsd !== null ? costLabel(microUsd) : "";

  const stepState = (nodeId: string, microUsd: number | null) => {
    if (view.activeNodeIds.includes(nodeId)) return t("groupExecution.status.active");
    if (view.blockedNodeIds.includes(nodeId)) return t("groupExecution.status.blocked");
    if (view.failedNodeIds.includes(nodeId)) return t("groupExecution.status.failed");
    if (running) return t("groupExecution.status.queued");
    return price(microUsd);
  };

  return (
    <section className="nf-flow-agent-run" aria-label={t("flowAgent.run.title")}>
      <div className="nf-flow-agent-run-head">
        <span>
          {running
            ? t("flowAgent.run.progress", { done: view.completedCount, total: view.totalCount })
            : t("flowAgent.run.title")}
        </span>
        <span>{price(total)}</span>
      </div>
      <ul className="nf-flow-agent-run-steps">
        {pending.map((step) => (
          <li key={step.nodeId}>
            <span>{step.title || t(`media.${step.type}`)}</span>
            <span>{stepState(step.nodeId, step.microUsd)}</span>
          </li>
        ))}
      </ul>
      {run.server && (
        <p className="nf-flow-agent-note">
          {t(billingEnabled ? "flowAgent.run.serverHint" : "groupExecution.serverHint")}
        </p>
      )}
      {(run.problem || plan.reasons?.includes("insufficientBalance")) && (
        <p role="alert" className="nf-flow-agent-note">
          {t(
            run.problem === "unconfirmed"
              ? "groupExecution.unconfirmed"
              : run.problem === "changed"
                ? "flowAgent.run.changed"
                : "flowAgent.run.balance",
          )}
        </p>
      )}
      {phase === "changed" && (
        <p role="alert" className="nf-flow-agent-note">
          {t(billingEnabled ? "groupExecution.changed" : "groupExecution.inputsChanged")}
        </p>
      )}
      {(failed || phase === "stopped") && (
        <p role="status" className="nf-flow-agent-note">
          {t(failed ? "flowAgent.run.failed" : "groupExecution.stopped")}
        </p>
      )}
      {!running && !failed && !plan.canRun && !plan.reasons?.includes("insufficientBalance") && (
        <p role="alert" className="nf-flow-agent-note">
          {t("flowAgent.run.blocked")}
        </p>
      )}
      {!billingEnabled && !running && (
        <p className="nf-flow-agent-note">{t("groupExecution.providerHint")}</p>
      )}
      <div className="nf-flow-agent-run-actions">
        {running ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="ml-auto"
            onClick={() => void run.cancel()}
          >
            {t("groupExecution.stop")}
          </Button>
        ) : (
          <>
            <Button
              type="button"
              size="sm"
              disabled={disabled || run.waiting || !priced || (!failed && !plan.canRun)}
              onClick={() => void (failed ? run.retry() : run.approve())}
            >
              {failed
                ? t("groupExecution.retry")
                : t("flowAgent.run.approve", { cost: price(plan.totalMicroUsd) }).trim()}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={run.held}
              onClick={run.dismiss}
            >
              {t("flowAgent.run.dismiss")}
            </Button>
          </>
        )}
      </div>
    </section>
  );
}

function ServerCard({
  item,
  disabled,
  stop,
  onContinue,
}: {
  item: FlowRunView;
  disabled: boolean;
  stop: (id: string) => void;
  onContinue?: (id: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const active = flowRunActive(item);
  const done = item.steps.filter((s) =>
    ["succeeded", "partial", "skipped"].includes(s.phase),
  ).length;
  const status = {
    stopping: "groupExecution.stopping",
    active: "groupExecution.serverRunning",
    review:
      item.reason === "INSUFFICIENT_BALANCE"
        ? "flowAgent.run.balance"
        : item.reason === "FLOW_CHANGED"
          ? "flowAgent.run.changed"
          : "flowAgent.run.blocked",
    stopped: "flowAgent.runStatus.cancelled",
    failed: "flowAgent.run.failed",
    partial: "groupExecution.partial",
    completed: "groupExecution.status.succeeded",
  } as const;
  const phaseLabels = {
    admitted: "groupExecution.status.active",
    succeeded: "groupExecution.status.succeeded",
    skipped: "groupExecution.status.succeeded",
    failed: "groupExecution.status.failed",
    blocked: "flowAgent.run.notStarted",
    cancelled: "flowAgent.runStatus.cancelled",
    partial: "flowAgent.run.partial",
    waiting: "groupExecution.status.queued",
    prepared: "groupExecution.status.queued",
  } as const;
  return (
    <section className="nf-flow-agent-run" aria-label={t("flowAgent.run.title")}>
      <div className="nf-flow-agent-run-head">
        <span>{t(status[item.status])}</span>
        <span>
          {done}/{item.steps.length}
        </span>
      </div>
      <ul className="nf-flow-agent-run-steps">
        {item.steps.map(({ nodeId, phase }) => (
          <li key={nodeId}>
            <span>{item.agent?.titles[nodeId]}</span>
            <span>{t(phaseLabels[phase])}</span>
          </li>
        ))}
      </ul>
      {active ? (
        <Button
          size="sm"
          variant="outline"
          disabled={item.status === "stopping"}
          onClick={() => stop(item.id)}
        >
          {t("groupExecution.stop")}
        </Button>
      ) : item.status === "review" || item.status === "stopped" ? null : (
        <>
          {item.agent?.followUp && <p className="nf-flow-agent-note">{item.agent.followUp}</p>}
          <Button size="sm" disabled={disabled} onClick={() => onContinue?.(item.id)}>
            {t("flowAgent.run.continue")}
          </Button>
        </>
      )}
    </section>
  );
}
