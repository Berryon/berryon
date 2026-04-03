/**
 * ChatPanel
 * AI agent chat panel displayed on the right side of the canvas.
 * Collapsed: floating AI button in bottom-right.
 * Expanded: 360px wide panel with message list + input.
 */

import { useAgentMessages, useClearAgentMessages } from "@/hooks/use-agent-messages";
import { sendAgentMessage } from "@/lib/agent/agent-client";
import { type ChatMessage, useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import {
  CheckCircleIcon,
  CircleNotchIcon,
  CursorIcon,
  PaperPlaneTiltIcon,
  RobotIcon,
  SpinnerGapIcon,
  SquareIcon,
  TrashIcon,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { ActionStatus } from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

// Floating trigger button (shown when panel is closed)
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
      <RobotIcon className="h-6 w-6" />
    </button>
  );
}

// Single action status card
function ActionStatusCard({ action }: { action: ActionStatus }) {
  const { t } = useTranslation("canvas");
  return (
    <div className="flex items-center gap-1.5 rounded-[10px] bg-muted/[0.52] px-3 py-2 text-xs text-muted-foreground">
      {action.status === "pending" && (
        <CircleNotchIcon className="h-3.5 w-3.5 shrink-0 animate-spin" />
      )}
      {action.status === "success" && (
        <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-[#22C55E]" />
      )}
      {action.status === "error" && (
        <WarningIcon className="h-3.5 w-3.5 shrink-0 text-destructive" />
      )}
      <span className="truncate">
        {action.label}
        {action.attempt && action.attempt > 1 && (
          <span className="ml-1 opacity-60">
            {t("chat.retryAttempt", { count: action.attempt })}
          </span>
        )}
      </span>
      {action.status === "error" && action.error && (
        <span className="ml-auto truncate text-destructive">{action.error}</span>
      )}
    </div>
  );
}

// Message bubble component
function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";

  if (isUser) {
    const content = message.segments[0]?.type === "text" ? message.segments[0].content : "";
    if (!content.trim()) return null;
    return (
      <div className="flex flex-col items-end">
        <div className="max-w-[85%] rounded-[14px] bg-accent px-4 py-2.5 text-sm leading-relaxed text-foreground">
          <p className="whitespace-pre-wrap break-words">{content}</p>
        </div>
      </div>
    );
  }

  // Assistant: render segments in order, skip empty text segments
  const visibleSegments = message.segments.filter(
    (seg) => seg.type === "action" || (seg.type === "text" && seg.content.trim().length > 0),
  );
  if (visibleSegments.length === 0) return null;

  return (
    <div className="flex flex-col items-start gap-1.5">
      {visibleSegments.map((seg, i) => {
        const segKey = `${message.id}-seg-${i}`;
        if (seg.type === "text") {
          return (
            <div
              key={segKey}
              className="max-w-[85%] rounded-[14px] bg-muted/[0.48] px-4 py-2.5 text-sm leading-relaxed text-foreground"
            >
              <Markdown
                remarkPlugins={[remarkGfm]}
                components={{
                  p: ({ children }) => <p className="mb-2 last:mb-0 break-words">{children}</p>,
                  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
                  ul: ({ children }) => (
                    <ul className="mb-2 list-disc pl-4 last:mb-0">{children}</ul>
                  ),
                  ol: ({ children }) => (
                    <ol className="mb-2 list-decimal pl-4 last:mb-0">{children}</ol>
                  ),
                  li: ({ children }) => <li className="mb-0.5">{children}</li>,
                  code: ({ children }) => (
                    <code className="rounded bg-background/60 px-1 py-0.5 text-xs">{children}</code>
                  ),
                  pre: ({ children }) => (
                    <pre className="my-2 overflow-x-auto rounded-[10px] bg-background/60 p-2 text-xs">
                      {children}
                    </pre>
                  ),
                  table: ({ children }) => (
                    <div className="my-2 overflow-x-auto">
                      <table className="w-full border-collapse text-xs">{children}</table>
                    </div>
                  ),
                  thead: ({ children }) => (
                    <thead className="border-b border-border">{children}</thead>
                  ),
                  th: ({ children }) => (
                    <th className="px-2 py-1 text-left font-semibold text-muted-foreground">
                      {children}
                    </th>
                  ),
                  td: ({ children }) => (
                    <td className="border-t border-border/50 px-2 py-1">{children}</td>
                  ),
                  del: ({ children }) => (
                    <del className="text-muted-foreground line-through">{children}</del>
                  ),
                  input: ({ checked, ...props }) => (
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled
                      className="mr-1.5 align-middle"
                      {...props}
                    />
                  ),
                  a: ({ href, children }) => (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-2 hover:text-foreground/80"
                    >
                      {children}
                    </a>
                  ),
                }}
              >
                {seg.content}
              </Markdown>
            </div>
          );
        }
        return <ActionStatusCard key={segKey} action={seg.action} />;
      })}
    </div>
  );
}

// Message list with auto-scroll
function MessageList() {
  const chatHistory = useAgentStore((s) => s.chatHistory);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation("canvas");

  // Auto-scroll to bottom whenever chatHistory changes (new messages or streaming)
  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  // Subscribe to store changes for auto-scroll
  useEffect(() => {
    return useAgentStore.subscribe(scrollToBottom);
  }, [scrollToBottom]);

  if (chatHistory.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground">
        <RobotIcon className="h-10 w-10 text-muted-foreground" />
        <div>
          <p className="text-sm font-medium text-foreground">{t("chat.assistantName")}</p>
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
    </div>
  );
}

// Selection indicator above the input
function SelectionIndicator() {
  const selectedInfo = useAgentStore((s) => s.selectedShapeInfo);
  const { t } = useTranslation("canvas");
  if (!selectedInfo) return null;

  const display =
    selectedInfo.labels.length <= 3
      ? selectedInfo.labels.join(t("chat.selectionSeparator"))
      : t("chat.selectionMany", {
          labels: selectedInfo.labels.slice(0, 3).join(t("chat.selectionSeparator")),
          count: selectedInfo.count,
        });

  return (
    <div className="px-3 pt-2.5">
      <div className="flex items-center gap-1.5 rounded-[10px] bg-background/55 px-3 py-2 text-xs text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)]">
        <CursorIcon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">
          {t("chat.selectedLabel")} <span className="font-medium">{display}</span>
        </span>
      </div>
    </div>
  );
}

// Input area at the bottom
function ChatInput() {
  const editorRef = useAgentStore((s) => s.editorRef);
  const projectId = useAIStore((s) => s.projectId);
  const { isWorking, interrupt, selectedShapeInfo } = useAgentStore();
  const queryClient = useQueryClient();
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const hasSelection = !!selectedShapeInfo;
  const { t } = useTranslation("canvas");

  const handleSend = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed || isWorking || !projectId || !editorRef) return;

    setInput("");

    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    await sendAgentMessage({
      editor: editorRef,
      projectId,
      message: trimmed,
    });

    // Refresh cached messages after SSE completes
    queryClient.invalidateQueries({ queryKey: ["agent-messages", projectId] });
  }, [input, isWorking, projectId, editorRef, queryClient]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  // Auto-resize textarea
  const handleInput = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const textarea = e.target;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
  }, []);

  return (
    <div className="px-3 pb-3 pt-2">
      <div className="flex items-end gap-2 rounded-[12px] bg-muted/55 p-2 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)]">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          placeholder={
            hasSelection ? t("chat.placeholderWithSelection") : t("chat.placeholderDefault")
          }
          rows={1}
          disabled={isWorking || !editorRef}
          className="flex-1 resize-none rounded-[10px] bg-transparent px-2 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:bg-background/70 focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
        />
        {isWorking ? (
          <button
            type="button"
            onClick={interrupt}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-background/90 text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label={t("chat.stopGeneration")}
          >
            <SquareIcon className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSend}
            disabled={!input.trim() || !projectId || !editorRef}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-background/90 text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-40"
            aria-label={t("chat.sendMessage")}
          >
            <PaperPlaneTiltIcon className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

// Main panel (expanded state)
function ChatPanelExpanded() {
  const { closePanel, clearHistory, hydrateMessages, isWorking, chatHistory } = useAgentStore();
  const projectId = useAIStore((s) => s.projectId);
  const { t } = useTranslation("canvas");
  const { data: dbMessages } = useAgentMessages(projectId ?? undefined);
  const clearMutation = useClearAgentMessages(projectId ?? undefined);
  // Track which projectId we last hydrated for
  const hydratedProjectRef = useRef<string | null>(null);

  // When projectId changes, clear store so new project's messages can hydrate
  useEffect(() => {
    if (projectId && projectId !== hydratedProjectRef.current) {
      clearHistory();
      hydratedProjectRef.current = null;
    }
  }, [projectId, clearHistory]);

  // Hydrate store from DB when we have messages for current project
  useEffect(() => {
    if (!projectId || hydratedProjectRef.current === projectId) return;
    if (dbMessages && dbMessages.length > 0) {
      hydratedProjectRef.current = projectId;
      hydrateMessages(dbMessages);
    } else if (dbMessages && dbMessages.length === 0) {
      // DB returned empty — mark as hydrated to avoid re-checking
      hydratedProjectRef.current = projectId;
    }
  }, [projectId, dbMessages, hydrateMessages]);

  const handleClear = useCallback(() => {
    clearHistory();
    clearMutation.mutate();
  }, [clearHistory, clearMutation]);

  return (
    <div className="pointer-events-auto fixed bottom-4 right-4 top-16 z-[200] flex w-[360px] flex-col rounded-[18px] border border-border/80 bg-popover/75 backdrop-blur-md">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <RobotIcon className="h-5 w-5 text-foreground" />
          <span className="text-sm font-semibold text-foreground">{t("chat.assistantName")}</span>
          {isWorking && <SpinnerGapIcon className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
        <div className="flex items-center gap-1">
          {chatHistory.length > 0 && (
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

      {/* Messages */}
      <MessageList />

      {/* Selection indicator + Input */}
      <div className="relative border-t border-border/80 bg-[linear-gradient(180deg,hsl(var(--popover)/0.96),hsl(var(--popover)/0.9))]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-[linear-gradient(180deg,hsl(var(--background)/0.12),transparent)]" />
        <div className="relative">
          <SelectionIndicator />
          <ChatInput />
        </div>
      </div>
    </div>
  );
}

/**
 * ChatPanel entry point
 * Renders either the trigger button or expanded panel
 */
export function ChatPanel() {
  const isOpen = useAgentStore((s) => s.isOpen);

  return isOpen ? <ChatPanelExpanded /> : <ChatTriggerButton />;
}
