import { BetaBadge } from "@/components/common/beta-badge";
import { agentEventKeys } from "@/hooks/use-agent-events";
import { decideAgentConfirmation } from "@/lib/agent/agent-client";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { SpinnerGapIcon } from "@phosphor-icons/react";
import type { AgentConfirmationRequestEvent, AgentEvent } from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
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
  const editorRef = useAgentStore((s) => s.editorRef);
  const isWorking = useAgentStore((s) => s.isWorking);
  const updateAgentEvent = useAgentStore((s) => s.updateAgentEvent);
  const projectId = useAIStore((s) => s.projectId);
  const queryClient = useQueryClient();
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

  const refreshAgentEvents = useCallback(() => {
    if (!projectId) return;
    void queryClient.invalidateQueries({ queryKey: agentEventKeys.detail(projectId) });
  }, [projectId, queryClient]);

  const updateConfirmationStatus = useCallback(
    (event: AgentConfirmationRequestEvent, status: "confirmed" | "cancelled") => {
      updateAgentEvent({ ...event, payload: { ...event.payload, status } });
    },
    [updateAgentEvent],
  );

  const handleConfirmConfirmation = useCallback(
    async (event: AgentConfirmationRequestEvent) => {
      if (!editorRef) return;
      try {
        await decideAgentConfirmation({
          confirmationId: event.payload.confirmationId,
          decision: "confirm",
          editor: editorRef,
        });
        updateConfirmationStatus(event, "confirmed");
        refreshAgentEvents();
      } catch (error) {
        console.warn("[Agent] Failed to confirm action:", error);
      }
    },
    [editorRef, refreshAgentEvents, updateConfirmationStatus],
  );

  const handleCancelConfirmation = useCallback(
    async (event: AgentConfirmationRequestEvent) => {
      try {
        await decideAgentConfirmation({
          confirmationId: event.payload.confirmationId,
          decision: "cancel",
        });
        updateConfirmationStatus(event, "cancelled");
        refreshAgentEvents();
      } catch (error) {
        console.warn("[Agent] Failed to cancel action:", error);
      }
    },
    [refreshAgentEvents, updateConfirmationStatus],
  );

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
      {visibleAgentEvents.length > 0 ? (
        <AgentEventCards
          events={visibleAgentEvents}
          onConfirmConfirmation={handleConfirmConfirmation}
          onCancelConfirmation={handleCancelConfirmation}
        />
      ) : null}
      {isWorking ? (
        <div className="flex items-center gap-2 rounded-[12px] bg-background/45 px-3 py-2 text-xs text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.56)]">
          <SpinnerGapIcon className="h-3.5 w-3.5 animate-spin" />
          <span>{t("chat.workingLabel")}</span>
        </div>
      ) : null}
    </div>
  );
}
