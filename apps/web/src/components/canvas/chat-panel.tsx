import { BetaBadge } from "@/components/common/beta-badge";
import { useAgentEvents } from "@/hooks/use-agent-events";
import { useAgentMessages, useClearAgentMessages } from "@/hooks/use-agent-messages";
import { cn } from "@/lib/utils";
import {
  AGENT_PANEL_MAX_WIDTH,
  AGENT_PANEL_MIN_WIDTH,
  useAgentStore,
} from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { TrashIcon, XIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AgentIcon } from "./agent-icon";
import { ChatModeSwitch } from "./chat-mode-switch";
import { ChatPanelComposer } from "./chat-panel-composer";
import { ChatPanelContent } from "./chat-panel-content";

function preventHorizontalSwipe(event: React.WheelEvent) {
  if (event.deltaX > 0) {
    event.preventDefault();
  }
}

function ChatTriggerButton() {
  const { openPanel } = useAgentStore();
  const { t } = useTranslation("canvas");

  return (
    <button
      type="button"
      onClick={openPanel}
      className="pointer-events-auto fixed bottom-6 right-6 z-[200] flex h-12 w-12 items-center justify-center rounded-full bg-popover text-foreground transition-all hover:bg-accent active:scale-95"
      aria-label={t("chat.openAssistant")}
    >
      <AgentIcon className="h-6 w-6" />
    </button>
  );
}

function ChatPanelExpanded() {
  const {
    closePanel,
    clearHistory,
    hydrateMessages,
    requestChatScrollToBottom,
    chatHistory,
    agentPanelWidth,
    setAgentPanelWidth,
  } = useAgentStore();
  const hasAgentEvents = useAgentStore((s) =>
    Object.values(s.agentEventsByRunId).some((events) => events.length > 0),
  );
  const projectId = useAIStore((s) => s.projectId);
  const setChatComposerMode = useAgentStore((s) => s.setChatComposerMode);
  const isWorking = useAgentStore((s) => s.isWorking);
  const { t } = useTranslation("canvas");
  const { data: dbMessages, isError: isMessageHistoryError } = useAgentMessages(
    projectId ?? undefined,
  );
  useAgentEvents(projectId ?? undefined);
  const clearMutation = useClearAgentMessages(projectId ?? undefined);
  // Track which projectId we last hydrated for
  const hydratedProjectRef = useRef<string | null>(null);
  const resizeDragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [isMessageHistoryReady, setIsMessageHistoryReady] = useState(false);

  // When projectId changes, clear store so new project's messages can hydrate
  useEffect(() => {
    if (projectId && projectId !== hydratedProjectRef.current) {
      clearHistory();
      hydratedProjectRef.current = null;
      setIsMessageHistoryReady(false);
      const savedMode = window.localStorage.getItem("berryon-chat-composer-mode");
      if (savedMode) {
        try {
          const byProject = JSON.parse(savedMode) as Record<string, string>;
          if (byProject[projectId] === "agent" || byProject[projectId] === "generation") {
            setChatComposerMode(byProject[projectId], projectId);
          } else {
            setChatComposerMode("agent", projectId);
          }
        } catch {
          setChatComposerMode("agent", projectId);
        }
      } else {
        setChatComposerMode("agent", projectId);
      }
    }
  }, [projectId, clearHistory, setChatComposerMode]);

  // Hydrate store from DB when we have messages for current project
  useEffect(() => {
    if (!projectId || hydratedProjectRef.current === projectId) return;
    if (dbMessages && dbMessages.length > 0) {
      hydratedProjectRef.current = projectId;
      hydrateMessages(dbMessages);
      requestChatScrollToBottom();
      setIsMessageHistoryReady(true);
    } else if (dbMessages && dbMessages.length === 0) {
      // DB returned empty — mark as hydrated to avoid re-checking
      hydratedProjectRef.current = projectId;
      requestChatScrollToBottom();
      setIsMessageHistoryReady(true);
    } else if (isMessageHistoryError) {
      hydratedProjectRef.current = projectId;
      requestChatScrollToBottom();
      setIsMessageHistoryReady(true);
    }
  }, [projectId, dbMessages, hydrateMessages, isMessageHistoryError, requestChatScrollToBottom]);

  const handleClear = useCallback(() => {
    clearHistory();
    clearMutation.mutate();
  }, [clearHistory, clearMutation]);
  const canClearHistory = chatHistory.length > 0 || hasAgentEvents;
  const handleResizePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      resizeDragRef.current = { startX: event.clientX, startWidth: agentPanelWidth };
      setIsResizing(true);
    },
    [agentPanelWidth],
  );

  const handleResizeKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setAgentPanelWidth(agentPanelWidth + 24);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setAgentPanelWidth(agentPanelWidth - 24);
      } else if (event.key === "Home") {
        event.preventDefault();
        setAgentPanelWidth(AGENT_PANEL_MIN_WIDTH);
      } else if (event.key === "End") {
        event.preventDefault();
        setAgentPanelWidth(AGENT_PANEL_MAX_WIDTH);
      }
    },
    [agentPanelWidth, setAgentPanelWidth],
  );

  useEffect(() => {
    if (!isResizing) return;

    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const handlePointerMove = (event: PointerEvent) => {
      const drag = resizeDragRef.current;
      if (!drag) return;
      setAgentPanelWidth(drag.startWidth + drag.startX - event.clientX);
    };

    const stopResize = () => {
      resizeDragRef.current = null;
      setIsResizing(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResize);
    window.addEventListener("pointercancel", stopResize);

    return () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResize);
      window.removeEventListener("pointercancel", stopResize);
    };
  }, [isResizing, setAgentPanelWidth]);

  return (
    <div
      onWheelCapture={preventHorizontalSwipe}
      className="pointer-events-auto fixed inset-y-0 right-0 z-[200] flex w-full max-w-full select-text flex-col border-border/80 border-l bg-popover/[0.82] shadow-[-18px_0_48px_hsl(var(--background)/0.28)] backdrop-blur-md overscroll-contain md:min-w-[320px]"
      style={{ width: agentPanelWidth }}
    >
      <div
        role="separator"
        aria-label={t("chat.resizePanel")}
        aria-orientation="vertical"
        aria-valuemin={AGENT_PANEL_MIN_WIDTH}
        aria-valuemax={AGENT_PANEL_MAX_WIDTH}
        aria-valuenow={agentPanelWidth}
        tabIndex={0}
        onPointerDown={handleResizePointerDown}
        onKeyDown={handleResizeKeyDown}
        className={cn(
          "absolute inset-y-0 -left-1.5 z-20 flex w-3 cursor-col-resize justify-center outline-none transition-colors before:my-3 before:w-px before:rounded-full before:bg-transparent before:transition-colors hover:bg-foreground/[0.02] hover:before:bg-border focus-visible:before:bg-ring",
          isResizing && "bg-foreground/[0.03] before:bg-ring",
        )}
      />
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <AgentIcon className="h-5 w-5 text-foreground" />
          <span className="text-sm font-semibold text-foreground">{t("chat.assistantName")}</span>
          <BetaBadge label={t("chat.betaLabel")} />
        </div>
        <div className="flex items-center gap-2">
          <ChatModeSwitch disabled={isWorking} />
          <div className="flex items-center gap-1">
            {canClearHistory && (
              <button
                type="button"
                onClick={handleClear}
                className="rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                aria-label={t("chat.clearHistory")}
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={closePanel}
              className="rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label={t("chat.closePanel")}
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <ChatPanelContent />

      <div className="relative border-t border-border/80 bg-[linear-gradient(180deg,hsl(var(--popover)/0.96),hsl(var(--popover)/0.9))]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-[linear-gradient(180deg,hsl(var(--background)/0.12),transparent)]" />
        <div className="relative">
          <ChatPanelComposer disabled={!isMessageHistoryReady} />
        </div>
      </div>
    </div>
  );
}

export function ChatPanel() {
  const isOpen = useAgentStore((s) => s.isOpen);

  return isOpen ? <ChatPanelExpanded /> : <ChatTriggerButton />;
}
