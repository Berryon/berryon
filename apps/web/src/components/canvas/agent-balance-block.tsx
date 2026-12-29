import { WalletIcon } from "@phosphor-icons/react";
import { ERROR_CODES } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { isBillingEnabled } from "@/lib/billing-display";
import type { MessageRunState } from "@/stores/agent-store-types";
import { openRechargeDialog } from "@/stores/use-recharge-store";

/** A run the Agent stopped because a paid tool call exceeded the prepaid balance. */
export function isBalanceBlockedRun(run: Pick<MessageRunState, "status" | "reason"> | undefined) {
  return (
    isBillingEnabled() &&
    run?.status === "blocked" &&
    run.reason?.code === ERROR_CODES.INSUFFICIENT_BALANCE
  );
}

/**
 * Replaces the failed tool card for a balance-blocked run: the assistant message above explains
 * the shortfall, and this is the one action that unblocks the user.
 */
export function AgentBalanceBlock() {
  const { t } = useTranslation("canvas");
  return (
    <div
      data-agent-balance-block
      className="flex w-full items-center gap-2 rounded-[12px] border border-border/70 bg-muted/42 p-3 text-sm"
    >
      <WalletIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 text-xs text-muted-foreground">
        {t("chat.balanceBlock.title")}
      </span>
      <button
        type="button"
        onClick={() => openRechargeDialog("insufficient_balance")}
        className="inline-flex h-8 shrink-0 items-center rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
      >
        {t("chat.actionFailure.recharge")}
      </button>
    </div>
  );
}
