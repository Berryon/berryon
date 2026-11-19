import { ArrowClockwiseIcon, WarningIcon } from "@phosphor-icons/react";
import type { AgentMessageErrorSegment } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { useAgentStore } from "@/stores/use-agent-store";

const ERROR_KIND_KEYS: Record<string, string> = {
  AGENT_PROTOCOL_VIOLATION: "protocol",
  AGENT_RUNTIME_TIMEOUT: "timeout",
  MODEL_REFERENCE_NOT_FOUND: "reference",
  MODEL_REFERENCE_LIMIT_EXCEEDED: "referenceLimit",
  REMOTE_IMAGE_FETCH_FAILED: "reference",
  AGENT_MAX_TOKENS: "limit",
  AGENT_MAX_TURNS: "limit",
  AGENT_REQUEST_FAILED: "request",
};

export function AgentMessageErrorCard({
  error,
  onRetry,
}: {
  error: AgentMessageErrorSegment;
  onRetry?: () => void;
}) {
  const { t } = useTranslation("canvas");
  const isWorking = useAgentStore((state) => state.isWorking);
  const kind = ERROR_KIND_KEYS[error.code ?? ""] ?? "runtime";

  return (
    <div
      data-agent-error-card
      className="w-full rounded-[12px] border border-destructive/25 bg-destructive/6 p-3 text-sm"
    >
      <div className="flex items-center gap-2">
        <WarningIcon className="h-4 w-4 shrink-0 text-destructive" />
        <span className="font-medium text-foreground">{t("chat.agentError.title")}</span>
        <span className="ml-auto rounded-full bg-background/70 px-2 py-1 text-[10px] text-muted-foreground">
          {t(`chat.agentError.kind.${kind}`)}
        </span>
      </div>
      <p className="mt-2 wrap-break-word text-xs leading-5 text-muted-foreground">
        {error.message}
      </p>
      {error.retryable && onRetry ? (
        <button
          type="button"
          disabled={isWorking}
          onClick={onRetry}
          className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-foreground px-3 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ArrowClockwiseIcon className="h-3.5 w-3.5" />
          {t("chat.agentError.retry")}
        </button>
      ) : null}
    </div>
  );
}
