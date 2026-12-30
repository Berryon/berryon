import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import type { AgentMessageSegment, NodeFlowDocument } from "@repo/shared";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { AgentBalanceBlock, isBalanceBlockedRun } from "@/components/canvas/agent-balance-block";
import { AgentMessageErrorCard } from "@/components/canvas/agent-message-error-card";
import { AgentMessageText, UserMessageBubble } from "@/components/canvas/agent-message-parts";
import { AgentMessageRoleLabel } from "@/components/canvas/agent-message-role-label";
import { AgentProcessTrace, buildAgentProcessTrace } from "@/components/canvas/agent-process-trace";
import { Shimmer } from "@/components/ui/shimmer";
import { keyedMessageSegments } from "@/lib/list-keys";
import { useAgentDraft } from "@/stores/agent-draft-store";
import type { ChatMessage } from "@/stores/use-agent-store";
import { FlowAgentUserText } from "./flow-agent-mention";

const isText = (
  segment: AgentMessageSegment,
): segment is Extract<AgentMessageSegment, { type: "text" }> =>
  segment.type === "text" && segment.content.trim().length > 0;

export function flowAgentMessageText(message: ChatMessage) {
  return message.segments
    .filter(isText)
    .map(({ content }) => content)
    .join("\n");
}

export const FlowAgentMessage = memo(function FlowAgentMessage({
  message,
  document,
  onLocate,
  working,
  onRetry,
  onUndo,
}: {
  message: ChatMessage;
  document?: NodeFlowDocument;
  onLocate: (nodeId: string) => void;
  working: boolean;
  onRetry?: () => void;
  onUndo?: () => void;
}) {
  const { t } = useTranslation("canvas");
  const { t: flow } = useTranslation("nodeFlow");
  const draft = useAgentDraft(message.requestId, working);
  if (message.role === "user") {
    const text = flowAgentMessageText(message);
    if (!text || !document) return null;
    return (
      <UserMessageBubble mode="agent">
        <FlowAgentUserText text={text} document={document} onLocate={onLocate} />
      </UserMessageBubble>
    );
  }

  const trace = buildAgentProcessTrace(
    message.segments.flatMap((segment) => (segment.type === "action" ? [segment.action] : [])),
    working,
    message.segments.some((segment) => segment.type === "error"),
    t,
    message.run,
  );
  const visible = message.segments.filter((segment) => isText(segment) || segment.type === "error");
  if (draft) visible.push({ type: "text", content: draft });
  if (visible.length === 0 && !working && !trace) return null;
  const hasText = visible.some(isText);
  const responding =
    working && !trace ? (
      <Shimmer className="px-1 text-xs text-muted-foreground">
        {t("agentEvents.process.responding")}
      </Shimmer>
    ) : null;
  return (
    <div data-chat-message-role="assistant" className="flex w-full flex-col items-start gap-2">
      <AgentMessageRoleLabel working={working} />
      {trace ? <AgentProcessTrace trace={trace} /> : null}
      {hasText ? null : responding}
      {keyedMessageSegments(visible).map(({ item: segment, key }) => {
        if (segment.type === "error")
          return <AgentMessageErrorCard key={key} error={segment} onRetry={onRetry} />;
        return segment.type === "text" ? (
          <AgentMessageText
            key={key}
            content={segment.content.replace(/([^\n])\n(?!\n)/g, "$1  \n")}
          />
        ) : null;
      })}
      {hasText ? responding : null}
      {isBalanceBlockedRun(message.run) ? <AgentBalanceBlock /> : null}
      {onUndo ? (
        <button
          type="button"
          onClick={onUndo}
          aria-label={flow("flowAgent.undo")}
          title={flow("flowAgent.undo")}
          className="-mt-1 grid h-7 w-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowCounterClockwiseIcon className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
});
