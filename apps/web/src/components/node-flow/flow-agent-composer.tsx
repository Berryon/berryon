import { CheckIcon, CursorIcon, HandCoinsIcon } from "@phosphor-icons/react";
import type { NodeFlowDocument } from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AgentComposerChip,
  AgentComposerControls,
  AgentComposerShell,
  AgentSendButton,
} from "@/components/canvas/agent-composer-shell";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCostLabel } from "@/lib/billing-display";
import { isComposingKey } from "@/lib/ime-keyboard";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";
import { useAgentStore } from "@/stores/use-agent-store";

const MAX_MESSAGE_LENGTH = 10_000;
const AUTO_BUDGETS = [1_000_000, 5_000_000, 20_000_000];

type Budget = Pick<
  FlowAgentRunController,
  "autoBudgetMicroUsd" | "setAutoBudgetMicroUsd" | "billingEnabled" | "held"
>;

export function FlowAgentComposer({
  run,
  document,
  selectedIds,
  working,
  disabled,
  onSend,
  onStop,
}: {
  run: Budget;
  document: NodeFlowDocument;
  selectedIds: readonly string[];
  working: boolean;
  disabled: boolean;
  onSend: (message: string) => void;
  onStop: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const draft = useAgentStore((state) => state.composerDraft);
  const setDraft = useAgentStore((state) => state.setComposerDraft);
  const canSend = !disabled && !working && draft.trim().length > 0;
  const send = () => {
    if (canSend) onSend(draft);
  };
  const selected = document.nodes.filter((node) => selectedIds.includes(node.id));
  const first = selected[0];
  let selection = "";
  if (selected.length > 1) selection = t("flowAgent.selectedContext", { count: selected.length });
  else if (first)
    selection = first.title || t(`media.${first.type === "playlist" ? "video" : first.type}`);

  return (
    <div className="px-3 pb-3 pt-2">
      <AgentComposerShell>
        <div className="relative min-h-[138px] px-4 pb-2 pt-4">
          <textarea
            data-agent-composer-input
            className="nodrag nopan nowheel field-sizing-content block max-h-40 min-h-[96px] w-full resize-none overflow-y-auto border-none bg-transparent text-sm leading-relaxed text-foreground outline-hidden placeholder:text-muted-foreground"
            value={draft}
            maxLength={MAX_MESSAGE_LENGTH}
            disabled={disabled}
            placeholder={t(first ? "flowAgent.placeholderSelected" : "flowAgent.placeholder")}
            aria-label={t("flowAgent.placeholder")}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || isComposingKey(event.nativeEvent))
                return;
              event.preventDefault();
              if (!event.repeat) send();
            }}
          />
        </div>
        <AgentComposerControls
          start={
            selection ? (
              <span
                data-flow-agent-selection
                className="flex h-8 min-w-0 max-w-[168px] items-center gap-1.5 rounded-full bg-muted/70 px-2.5 text-xs font-medium text-foreground"
                title={selected.map((node) => node.title).join(" · ")}
              >
                <CursorIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{selection}</span>
              </span>
            ) : null
          }
          end={
            <>
              {run.billingEnabled ? <BudgetChip run={run} /> : null}
              <AgentSendButton
                working={working}
                disabled={!canSend}
                onSend={send}
                onStop={onStop}
              />
            </>
          }
        />
      </AgentComposerShell>
    </div>
  );
}

function BudgetChip({ run }: { run: Budget }) {
  const { t } = useTranslation("nodeFlow");
  const exactLabel = useCostLabel("approval");
  const costLabel = (amount: number) =>
    amount % 1_000_000 === 0 ? `$${amount / 1_000_000}` : exactLabel(amount);
  const [open, setOpen] = useState(false);
  const { autoBudgetMicroUsd: budget } = run;
  const options = [null, ...AUTO_BUDGETS];
  const choose = (amount: number | null) => {
    run.setAutoBudgetMicroUsd(amount);
    setOpen(false);
  };
  return (
    <Popover open={open && !run.held} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <AgentComposerChip
          icon={<HandCoinsIcon className="h-3.5 w-3.5 shrink-0" />}
          disabled={run.held}
          aria-label={t("flowAgent.budget.label")}
          className="max-w-[160px]"
        >
          {budget === null
            ? t("flowAgent.budget.askShort")
            : t("flowAgent.budget.left", { cost: costLabel(budget) })}
        </AgentComposerChip>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        sideOffset={8}
        collisionPadding={16}
        style={{ zIndex: 300 }}
        className="w-[min(280px,calc(100vw-24px))] rounded-[18px] border-border/80 bg-popover/95 p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl"
      >
        <p className="px-2.5 pb-1.5 pt-2 text-xs text-muted-foreground">
          {t("flowAgent.budget.label")}
        </p>
        {options.map((amount) => {
          const checked = amount === null ? budget === null : budget === amount;
          return (
            <button
              key={amount ?? "ask"}
              type="button"
              aria-pressed={checked}
              onClick={() => choose(amount)}
              className="flex h-9 w-full items-center justify-between gap-3 rounded-[10px] px-2.5 text-left text-[13px] text-foreground transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-hidden"
            >
              <span className="truncate">
                {amount === null
                  ? t("flowAgent.budget.ask")
                  : t("flowAgent.budget.auto", { cost: costLabel(amount) })}
              </span>
              {checked ? <CheckIcon className="h-4 w-4 shrink-0" /> : null}
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}
