import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useCostLabel } from "@/lib/billing-display";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";

export function FlowAgentRunCard({
  run,
  disabled,
}: {
  run: FlowAgentRunController;
  disabled: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const costLabel = useCostLabel("approval");
  const { request, plan, view, running, billingEnabled } = run;
  if (!request || !plan) return null;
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
      {!running && !failed && !plan.canRun && (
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
              disabled={disabled || !priced || (!failed && !plan.canRun)}
              onClick={() => void (failed ? run.retry() : run.approve())}
            >
              {failed
                ? t("groupExecution.retry")
                : t("flowAgent.run.approve", { cost: price(plan.totalMicroUsd) }).trim()}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={run.dismiss}>
              {t("flowAgent.run.dismiss")}
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
