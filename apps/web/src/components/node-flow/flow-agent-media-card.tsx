import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useCostLabel } from "@/lib/billing-display";
import type { FlowAgentMediaController } from "@/pages/node-flow/use-flow-agent-media";

export function FlowAgentMediaCard({
  media,
  disabled,
}: {
  media: FlowAgentMediaController;
  disabled: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const label = useCostLabel("approval");
  const { batch } = media;
  if (!batch) return null;
  const { phase, items, results, totalMicroUsd } = batch;
  const cost = totalMicroUsd === null ? "" : label(totalMicroUsd);
  const pending = phase === "pending" || phase === "changed";
  return (
    <section className="nf-flow-agent-run" aria-label={t("flowAgent.media.title")}>
      <div className="nf-flow-agent-run-head">
        <span>{t("flowAgent.media.title")}</span>
        <span>{cost}</span>
      </div>
      <ul className="nf-flow-agent-run-steps">
        {items.map(({ sourceTitle, title, request, edit }, index) => {
          const result = results?.[index];
          return (
            <li key={JSON.stringify(edit)}>
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <strong>{title}</strong> · {sourceTitle}
                {edit.prompt && <div>{edit.prompt}</div>}
                {result?.error && <div className="text-amber-200">{result.error}</div>}
              </div>
              <span>
                {result
                  ? result.result === "succeeded"
                    ? t("flowAgent.media.done")
                    : t("groupExecution.status.failed")
                  : totalMicroUsd === null
                    ? ""
                    : label(request.approvedMicroUsd)}
              </span>
            </li>
          );
        })}
      </ul>
      {phase === "changed" && (
        <p role="alert" className="nf-flow-agent-note">
          {t("flowAgent.media.changed")}
        </p>
      )}
      {phase === "blocked" && (
        <p role="alert" className="nf-flow-agent-note">
          {t("flowAgent.media.blocked")}
        </p>
      )}
      {phase === "checking" && (
        <p role="status" className="nf-flow-agent-note">
          {t("flowAgent.steps.edit_media.running")}
        </p>
      )}
      {totalMicroUsd === null && (
        <p className="nf-flow-agent-note">{t("groupExecution.providerHint")}</p>
      )}
      {phase === "running" ? (
        <p role="status" className="nf-flow-agent-note">
          {t("groupExecution.status.active")}
        </p>
      ) : (
        <div className="nf-flow-agent-run-actions flex-wrap">
          {pending && (
            <Button
              type="button"
              size="sm"
              disabled={disabled}
              onClick={() => void media.approve()}
            >
              {t("flowAgent.media.approve", { cost }).trim()}
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" onClick={media.dismiss}>
            {t(
              pending || phase === "checking" ? "flowAgent.media.dismiss" : "flowAgent.media.close",
            )}
          </Button>
        </div>
      )}
    </section>
  );
}
