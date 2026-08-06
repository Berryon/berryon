import { type ChatMessage, useAgentStore } from "@/stores/use-agent-store";
import { ArrowDownIcon, ArrowRightIcon } from "@phosphor-icons/react";
import type { AgentEvent } from "@repo/shared";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AgentEventCards } from "./agent-event-cards";
import { AgentIcon } from "./agent-icon";
import { MessageBubble } from "./agent-message-bubble";
import { AgentThinkingIndicator } from "./agent-thinking-indicator";
import { getVisibleAgentEvents } from "./chat-panel-visible-events";

const EMPTY_AGENT_EVENTS: AgentEvent[] = [];
const STARTER_PROMPTS = ["campaign", "directions", "plan"] as const;
const SCROLL_FOLLOW_THRESHOLD = 48;

function hasVisibleAssistantResponse(message: ChatMessage | undefined) {
  if (!message || message.role !== "assistant") {
    return false;
  }

  return message.segments.some(
    (segment) =>
      segment.type === "action" ||
      segment.type === "generation_task" ||
      (segment.type === "text" && segment.content.trim().length > 0),
  );
}

export function ChatPanelContent() {
  const chatHistory = useAgentStore((s) => s.chatHistory);
  const agentEvents = useAgentStore((s) => {
    if (!s.activeRunId) return EMPTY_AGENT_EVENTS;
    return s.agentEventsByRunId[s.activeRunId] ?? EMPTY_AGENT_EVENTS;
  });
  const isWorking = useAgentStore((s) => s.isWorking);
  const editorRef = useAgentStore((s) => s.editorRef);
  const setComposerDraft = useAgentStore((s) => s.setComposerDraft);
  const chatScrollRequest = useAgentStore((s) => s.chatScrollRequest);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const lastScrollRequestRef = useRef(chatScrollRequest);
  const followRef = useRef(true);
  const [isFollowEnabled, setIsFollowEnabled] = useState(true);
  const { t } = useTranslation("canvas");
  const visibleAgentEvents = getVisibleAgentEvents(agentEvents, chatHistory.length > 0);
  const lastMessage = chatHistory[chatHistory.length - 1];
  const showThinking = isWorking && !hasVisibleAssistantResponse(lastMessage);
  const hasChatContent = chatHistory.length > 0 || visibleAgentEvents.length > 0;

  const updateFollowEnabled = useCallback((enabled: boolean) => {
    followRef.current = enabled;
    setIsFollowEnabled(enabled);
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= SCROLL_FOLLOW_THRESHOLD;
    updateFollowEnabled(isAtBottom);
  }, [updateFollowEnabled]);

  const handleJumpToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    updateFollowEnabled(true);
  }, [updateFollowEnabled]);

  const handleStarterPrompt = (prompt: string) => {
    setComposerDraft(prompt);
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>("[data-agent-composer-input]")?.focus();
    });
  };

  // Start at the latest message when chat content appears, then stay pinned while
  // content resizes (streaming text, lazy images, event cards) unless the user
  // has scrolled away from the bottom. Observe the content element, not the
  // scroll container: the container keeps a fixed height, so its own size never
  // changes when messages grow; only the inner content box does.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content || !hasChatContent) return;
    el.scrollTop = el.scrollHeight;
    const observer = new ResizeObserver(() => {
      if (followRef.current) {
        el.scrollTop = el.scrollHeight;
      }
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [hasChatContent]);

  useEffect(() => {
    if (chatScrollRequest === lastScrollRequestRef.current) return;
    lastScrollRequestRef.current = chatScrollRequest;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    updateFollowEnabled(true);
  }, [chatScrollRequest, updateFollowEnabled]);

  if (chatHistory.length === 0 && visibleAgentEvents.length === 0) {
    return (
      <div className="flex flex-1 overflow-y-auto px-4 py-6 text-muted-foreground">
        <div className="m-auto w-full max-w-sm text-center">
          <AgentIcon className="mx-auto h-10 w-10 text-muted-foreground" />
          <div className="mt-3">
            <p className="text-sm font-medium text-foreground">{t("chat.emptyTitle")}</p>
            <p className="mt-1 text-xs">{t("chat.emptyDescription")}</p>
          </div>

          <div className="mt-6 text-left">
            <p className="px-1 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              {t("chat.starterLabel")}
            </p>
            <div className="mt-2 space-y-2">
              {STARTER_PROMPTS.map((promptKey) => {
                const title = t(`chat.starterPrompts.${promptKey}.title`);
                const prompt = t(`chat.starterPrompts.${promptKey}.prompt`);
                return (
                  <button
                    type="button"
                    key={promptKey}
                    disabled={isWorking || !editorRef}
                    onClick={() => handleStarterPrompt(prompt)}
                    className="group flex w-full items-start gap-3 rounded-xl border border-border/70 bg-background/45 px-3 py-3 text-left transition-[border-color,background-color,transform] hover:-translate-y-px hover:border-foreground/20 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-medium text-foreground">{title}</span>
                      <span className="mt-1 line-clamp-2 block text-[11px] leading-4 text-muted-foreground">
                        {prompt}
                      </span>
                    </span>
                    <ArrowRightIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={scrollRef} onScroll={handleScroll} className="h-full overflow-y-auto px-4 py-4">
        <div ref={contentRef} className="space-y-3">
          {chatHistory.map((msg) => (
            <MessageBubble key={msg.id} message={msg} />
          ))}
          {visibleAgentEvents.length > 0 ? <AgentEventCards events={visibleAgentEvents} /> : null}
          {showThinking ? <AgentThinkingIndicator /> : null}
        </div>
      </div>
      {!isFollowEnabled ? (
        <button
          type="button"
          onClick={handleJumpToBottom}
          aria-label={t("chat.scrollToBottom")}
          title={t("chat.scrollToBottom")}
          className="absolute bottom-3 left-1/2 z-20 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full border border-border/80 bg-popover text-foreground shadow-[0_8px_24px_hsl(var(--background)/0.35)] transition-all hover:bg-accent active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowDownIcon className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
