import { CheckCircleIcon, WarningIcon } from "@phosphor-icons/react";
import type { FlowAgentRunReport, FlowRunView, NodeFlowDocument } from "@repo/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { type DesktopAiNeed, getDesktopAiNeed } from "@/lib/api-keys";
import { useBillingEnabled } from "@/lib/billing-display";
import {
  flowAgentFailures,
  flowAgentLabels,
  flowAgentReportItems,
  flowAgentUncharged,
} from "@/lib/flow-agent-steps";
import { getNodeFlowErrorKey } from "@/lib/generation-preparation-error";
import { FlowAgentNote, FlowAgentTile } from "./flow-agent-steps-card";

export function FlowAgentReport({
  document,
  nodes,
  run,
  note,
  need,
  action,
  onLocate,
}: {
  document: NodeFlowDocument;
  nodes: FlowAgentRunReport["nodes"];
  run?: FlowRunView;
  note?: string;
  need?: DesktopAiNeed | null;
  action?: ReactNode;
  onLocate?: (nodeId: string) => void;
}) {
  const { t, i18n } = useTranslation("nodeFlow");
  const billingEnabled = useBillingEnabled();
  const items = flowAgentReportItems(document, nodes, run);
  const labels = flowAgentLabels(items, 24);
  const done = nodes.filter(({ result }) => result === "succeeded").length;
  const unfinished = nodes.length - done;
  const failures = flowAgentFailures(document, nodes);
  const nextStep = need ?? failures.map(({ code }) => getDesktopAiNeed(code)).find(Boolean);
  const names = new Intl.ListFormat(i18n.resolvedLanguage, { type: "conjunction" });
  const StatusIcon = unfinished ? WarningIcon : CheckCircleIcon;
  return (
    <section
      aria-label={t("flowAgent.run.results")}
      data-flow-agent-report={unfinished ? "incomplete" : "done"}
      className="w-full space-y-2.5"
    >
      <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
        <StatusIcon className="h-3.5 w-3.5 shrink-0" />
        {[
          done > 0 && t("flowAgent.run.succeeded", { count: done }),
          unfinished > 0 && t("flowAgent.run.unfinished", { count: unfinished }),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-2">
        {items.map((item, index) => (
          <FlowAgentTile
            key={`${item.nodeId}:${nodes[index]?.title}`}
            item={item}
            label={labels.get(item)}
            onLocate={onLocate}
          />
        ))}
      </div>
      {failures.length > 0 ? (
        <div className="w-full rounded-[12px] border border-destructive/25 bg-destructive/6 p-3">
          <ul className="space-y-2">
            {failures.map(({ titles, code, text }) => (
              <li key={`${code}:${text}`} className="text-xs leading-5 wrap-break-word">
                {titles.length > 0 ? (
                  <span className="block font-medium text-foreground">{names.format(titles)}</span>
                ) : null}
                <span className="text-muted-foreground">
                  {text ?? t(getNodeFlowErrorKey(code))}
                </span>
              </li>
            ))}
          </ul>
          {(billingEnabled && flowAgentUncharged(document, nodes, run)) || action ? (
            <div className="mt-2.5 flex min-h-8 items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {billingEnabled && flowAgentUncharged(document, nodes, run)
                  ? t("flowAgent.run.uncharged")
                  : null}
              </span>
              {action}
            </div>
          ) : null}
        </div>
      ) : null}
      {note ? <FlowAgentNote alert>{note}</FlowAgentNote> : null}
      {failures.length === 0 && action ? action : null}
      {nextStep ? (
        <div className="flex flex-wrap gap-2">
          <AddApiKeyButton need={nextStep} />
        </div>
      ) : null}
    </section>
  );
}
