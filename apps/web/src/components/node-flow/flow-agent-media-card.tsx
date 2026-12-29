import type { NodeFlowDocument } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { useCostLabel } from "@/lib/billing-display";
import { type FlowAgentItemState, flowAgentItem } from "@/lib/flow-agent-steps";
import type { FlowAgentMediaController } from "@/pages/node-flow/use-flow-agent-media";
import {
  FlowAgentBalanceCard,
  FlowAgentCard,
  FlowAgentCardButton,
  FlowAgentNote,
  FlowAgentThumbnail,
} from "./flow-agent-steps-card";

export function FlowAgentMediaCard({
  media,
  document,
  disabled,
  onLocate,
}: {
  media: FlowAgentMediaController;
  document: NodeFlowDocument;
  disabled: boolean;
  onLocate?: (nodeId: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const costLabel = useCostLabel();
  const { batch } = media;
  if (!batch) return null;
  const { phase, items, results, totalMicroUsd } = batch;
  const cost = totalMicroUsd === null ? "" : costLabel(totalMicroUsd);
  const pending = phase === "pending" || phase === "changed";
  if (
    pending &&
    totalMicroUsd !== null &&
    media.availableMicroUsd !== undefined &&
    totalMicroUsd > media.availableMicroUsd
  )
    return (
      <FlowAgentBalanceCard
        remaining={totalMicroUsd}
        available={media.availableMicroUsd}
        onRecharge={media.recharge}
        onCancel={media.dismiss}
        disabled={disabled}
      />
    );
  const itemState = (index: number): FlowAgentItemState => {
    if (phase === "running") return "active";
    const result = results?.[index]?.result;
    if (!result) return "pending";
    return result === "succeeded" ? "done" : "failed";
  };
  let title = t("flowAgent.media.title");
  if (phase === "running")
    title = cost ? t("flowAgent.media.pricedProgress", { cost }) : t("flowAgent.media.running");
  else if (phase === "checking") title = t("flowAgent.media.checking");
  else if (phase === "failed") title = t("flowAgent.media.failed");
  const errors = [...new Set(results?.flatMap(({ error }) => error ?? []))];
  let note = "";
  if (phase === "changed") note = t("flowAgent.media.changed");
  if (phase === "blocked") note = t("flowAgent.media.blocked");
  return (
    <FlowAgentCard
      label={t("flowAgent.media.title")}
      title={title}
      active={phase === "running" || phase === "checking"}
      footer={
        phase === "running" ? null : (
          <>
            {note ? <FlowAgentNote alert>{note}</FlowAgentNote> : null}
            {errors.map((error) => (
              <FlowAgentNote key={error} alert>
                {error}
              </FlowAgentNote>
            ))}
            {pending && totalMicroUsd === null ? (
              <FlowAgentNote>{t("flowAgent.run.providerHint")}</FlowAgentNote>
            ) : null}
            <div className="mt-2 flex min-h-8 items-center justify-end gap-1.5">
              <FlowAgentCardButton onClick={media.dismiss}>
                {t(
                  pending || phase === "checking"
                    ? "flowAgent.media.dismiss"
                    : "flowAgent.media.close",
                )}
              </FlowAgentCardButton>
              {pending && !disabled ? (
                <FlowAgentCardButton primary onClick={() => void media.approve()}>
                  {t("flowAgent.media.approve", { cost }).trim()}
                </FlowAgentCardButton>
              ) : null}
            </div>
          </>
        )
      }
    >
      <ul className="space-y-2.5">
        {items.map(({ sourceTitle, title: operation, edit }, index) => {
          const source = flowAgentItem(document, edit.nodeId, itemState(index));
          const node = document.nodes.find(({ id }) => id === edit.nodeId);
          return (
            <li key={JSON.stringify(edit)}>
              <button
                type="button"
                disabled={!node || !onLocate}
                onClick={() => onLocate?.(edit.nodeId)}
                className="group flex w-full min-w-0 items-start gap-2.5 rounded-[10px] text-left text-xs leading-5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="w-12 shrink-0">
                  <FlowAgentThumbnail item={{ ...source, result: node?.media?.url ?? null }} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-foreground">{operation}</span>
                  <span className="block truncate text-muted-foreground">{sourceTitle}</span>
                  {edit.prompt ? (
                    <span className="line-clamp-2 text-muted-foreground wrap-break-word">
                      {edit.prompt}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </FlowAgentCard>
  );
}
