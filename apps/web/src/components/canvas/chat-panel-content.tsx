import { BetaBadge } from "@/components/common/beta-badge";
import { useAgentStore } from "@/stores/use-agent-store";
import { SpinnerGapIcon } from "@phosphor-icons/react";
import type { AgentEvent } from "@repo/shared";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { AgentEventCards } from "./agent-event-cards";
import { AgentIcon } from "./agent-icon";
import { MessageBubble } from "./agent-message-bubble";
import { getVisibleAgentEvents } from "./chat-panel-visible-events";

const EMPTY_AGENT_EVENTS: AgentEvent[] = [];

export function ChatPanelContent() {
  const chatHistory = useAgentStore((s) => s.chatHistory);
  const agentEvents = useAgentStore((s) => {
    if (!s.activeRunId) return EMPTY_AGENT_EVENTS;
    return s.agentEventsByRunId[s.activeRunId] ?? EMPTY_AGENT_EVENTS;
  });
  const isWorking = useAgentStore((s) => s.isWorking);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation("canvas");
  const visibleAgentEvents = getVisibleAgentEvents(agentEvents, chatHistory.length > 0);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    return useAgentStore.subscribe(scrollToBottom);
  }, [scrollToBottom]);

  if (chatHistory.length === 0 && visibleAgentEvents.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground">
        <AgentIcon className="h-10 w-10 text-muted-foreground" />
        <div>
          <div className="flex items-center justify-center gap-2">
            <p className="text-sm font-medium text-foreground">{t("chat.assistantName")}</p>
            <BetaBadge label={t("chat.betaLabel")} />
          </div>
          <p className="mt-1 text-xs">{t("chat.emptyDescription")}</p>
        </div>
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
      {chatHistory.map((msg) => (
        <MessageBubble key={msg.id} message={msg} />
      ))}
      {visibleAgentEvents.length > 0 ? <AgentEventCards events={visibleAgentEvents} /> : null}
      {isWorking ? (
        <div className="flex items-center gap-2 rounded-[12px] bg-background/45 px-3 py-2 text-xs text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.56)]">
          <SpinnerGapIcon className="h-3.5 w-3.5 animate-spin" />
          <span>{t("chat.workingLabel")}</span>
        </div>
      ) : null}
    </div>
  );
}
