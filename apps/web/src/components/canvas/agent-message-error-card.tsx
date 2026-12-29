import { ArrowClockwiseIcon, KeyIcon, WalletIcon, WarningIcon } from "@phosphor-icons/react";
import { type AgentMessageErrorSegment, isPaywallError } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { getApiKeyCopy, getApiKeyNeed } from "@/lib/api-keys";
import { useBillingEnabled } from "@/lib/billing-display";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";
import { openRechargeDialog } from "@/stores/use-recharge-store";

const ERROR_KIND_KEYS: Record<string, string> = {
  AGENT_PROTOCOL_VIOLATION: "protocol",
  AGENT_RUNTIME_TIMEOUT: "timeout",
  MODEL_REFERENCE_NOT_FOUND: "reference",
  MODEL_REFERENCE_LIMIT_EXCEEDED: "referenceLimit",
  REMOTE_IMAGE_FETCH_FAILED: "reference",
  AGENT_MAX_TOKENS: "limit",
  AGENT_MAX_TURNS: "limit",
  AGENT_REQUEST_FAILED: "request",
  INSUFFICIENT_BALANCE: "balance",
};

export function AgentMessageErrorCard({
  error,
  onRetry,
}: {
  error: AgentMessageErrorSegment;
  onRetry?: () => void;
}) {
  const { t } = useTranslation("canvas");
  const billingEnabled = useBillingEnabled();
  const isWorking = useAgentStore((state) => state.isWorking);
  const kind = ERROR_KIND_KEYS[error.code ?? ""] ?? "runtime";
  const keyNeed = getApiKeyNeed(error.code);
  const keyCopy = keyNeed ? getApiKeyCopy(keyNeed) : null;

  return (
    <div
      data-agent-error-card
      className={cn(
        "w-full rounded-[12px] border p-3 text-sm",
        keyCopy ? "border-border bg-muted/42" : "border-destructive/25 bg-destructive/6",
      )}
    >
      <div className="flex items-center gap-2">
        {keyCopy ? (
          <KeyIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
        ) : (
          <WarningIcon className="h-4 w-4 shrink-0 text-destructive" />
        )}
        <span className="font-medium text-foreground">
          {keyCopy?.title ?? t("chat.agentError.title")}
        </span>
        {keyCopy ? null : (
          <span className="ml-auto rounded-full bg-background/70 px-2 py-1 text-[10px] text-muted-foreground">
            {t(`chat.agentError.kind.${kind}`)}
          </span>
        )}
      </div>
      <p className="mt-2 wrap-break-word text-xs leading-5 text-muted-foreground">
        {keyCopy?.message ?? error.message}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 empty:hidden">
        {keyNeed ? <AddApiKeyButton need={keyNeed} /> : null}
        {!keyNeed && billingEnabled && isPaywallError(error.code) ? (
          <button
            type="button"
            onClick={() => openRechargeDialog("insufficient_balance")}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            <WalletIcon className="h-3.5 w-3.5" />
            {t("chat.actionFailure.recharge")}
          </button>
        ) : null}
        {error.retryable && onRetry ? (
          <button
            type="button"
            disabled={isWorking}
            onClick={onRetry}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
              keyCopy ? "border border-border text-foreground" : "bg-foreground text-background",
            )}
          >
            <ArrowClockwiseIcon className="h-3.5 w-3.5" />
            {t("chat.agentError.retry")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
