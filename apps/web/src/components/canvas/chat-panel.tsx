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
import Markdown from "react-markdown";

// Floating trigger button (shown when panel is closed)
function ChatTriggerButton() {
  const { openPanel } = useAgentStore();

  return (
    <button
      type="button"
      onClick={openPanel}
      className="pointer-events-auto fixed bottom-6 right-6 z-[200] flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-[#27272a] text-foreground shadow-[0_12px_32px_rgba(0,0,0,0.4)] transition-all hover:bg-[#3f3f46] active:scale-95"
      aria-label="Open AI Assistant"
    >
      <RobotIcon className="h-6 w-6" />
    </button>
  );
}

// Action status cards below assistant messages
// Shows only the latest status per action type (retries replace previous errors)
function ActionStatusList({ actions }: { actions: ActionStatus[] }) {
  if (actions.length === 0) return null;

  // Keep only the latest entry per action type
  const latestByType = new Map<string, ActionStatus>();
  for (const action of actions) {
    latestByType.set(action.type, action);
  }
  const visible = [...latestByType.values()];

  return (
    <div className="mt-1 flex flex-col gap-1">
      {visible.map((action) => (
        <div
          key={action.type}
          className="flex items-center gap-1.5 rounded-xl border border-white/8 bg-[#27272a] px-3 py-2 text-xs text-muted-foreground"
        >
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
              <span className="ml-1 opacity-60">（第 {action.attempt} 次尝试）</span>
            )}
          </span>
          {action.status === "error" && action.error && (
            <span className="ml-auto truncate text-destructive">{action.error}</span>
          )}
        </div>
      ))}
    </div>
  );
}

// Message bubble component
function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  const hasContent = message.content.trim().length > 0;
  const hasActions = !isUser && message.actions && message.actions.length > 0;

  // Hide empty assistant messages with no actions (e.g. LLM went straight to tool_use)
  if (!isUser && !hasContent && !hasActions) return null;

  return (
    <div className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
      {hasContent && (
        <div
          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
            isUser ? "bg-[#27272a] text-foreground" : "bg-[#222225] text-foreground"
          }`}
        >
          {isUser ? (
            <p className="whitespace-pre-wrap break-words">{message.content}</p>
          ) : (
            <Markdown
              components={{
                p: ({ children }) => <p className="mb-2 last:mb-0 break-words">{children}</p>,
                strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
                ul: ({ children }) => <ul className="mb-2 list-disc pl-4 last:mb-0">{children}</ul>,
                ol: ({ children }) => (
                  <ol className="mb-2 list-decimal pl-4 last:mb-0">{children}</ol>
                ),
                li: ({ children }) => <li className="mb-0.5">{children}</li>,
                code: ({ children }) => (
                  <code className="rounded bg-black/20 px-1 py-0.5 text-xs">{children}</code>
                ),
                pre: ({ children }) => (
                  <pre className="my-2 overflow-x-auto rounded-xl bg-black/20 p-2 text-xs">
                    {children}
                  </pre>
                ),
              }}
            >
              {message.content}
            </Markdown>
          )}
        </div>
      )}
      {hasActions && <ActionStatusList actions={message.actions!} />}
    </div>
  );
}

// Message list with auto-scroll
function MessageList() {
  const chatHistory = useAgentStore((s) => s.chatHistory);
  const scrollRef = useRef<HTMLDivElement>(null);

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
          <p className="text-sm font-medium text-foreground">AI 助手</p>
          <p className="mt-1 text-xs">描述你想要的内容，我来帮你创作</p>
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
  if (!selectedInfo) return null;

  const display =
    selectedInfo.labels.length <= 3
      ? selectedInfo.labels.join("、")
      : `${selectedInfo.labels.slice(0, 3).join("、")} 等 ${selectedInfo.count} 个`;

  return (
    <div className="flex items-center gap-1.5 border-b border-white/8 px-4 py-2 text-xs text-muted-foreground">
      <CursorIcon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">
        已选中: <span className="font-medium">{display}</span>
      </span>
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
    <div className="border-t border-white/8 p-3">
      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          placeholder={hasSelection ? "对选中的元素说..." : "描述你的需求..."}
          rows={1}
          disabled={isWorking || !editorRef}
          className="flex-1 resize-none rounded-xl border border-white/8 bg-[#27272a] px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-white/15 disabled:opacity-50"
        />
        {isWorking ? (
          <button
            type="button"
            onClick={interrupt}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#27272a] text-foreground transition-colors hover:bg-[#3f3f46]"
            aria-label="Stop generation"
          >
            <SquareIcon className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSend}
            disabled={!input.trim() || !projectId || !editorRef}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#27272a] text-foreground transition-colors hover:bg-[#3f3f46] disabled:opacity-40"
            aria-label="Send message"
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
    <div className="pointer-events-auto fixed bottom-4 right-4 top-16 z-[200] flex w-[360px] flex-col rounded-[24px] border border-white/10 bg-[#1c1c1e] shadow-[0_18px_40px_rgba(0,0,0,0.5)]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
        <div className="flex items-center gap-2">
          <RobotIcon className="h-5 w-5 text-foreground" />
          <span className="text-sm font-semibold text-foreground">AI 助手</span>
          {isWorking && <SpinnerGapIcon className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
        <div className="flex items-center gap-1">
          {chatHistory.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="rounded-xl p-1.5 text-muted-foreground transition-colors hover:bg-[#27272a] hover:text-foreground"
              aria-label="Clear chat history"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={closePanel}
            className="rounded-xl p-1.5 text-muted-foreground transition-colors hover:bg-[#27272a] hover:text-foreground"
            aria-label="Close panel"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <MessageList />

      {/* Selection indicator + Input */}
      <SelectionIndicator />
      <ChatInput />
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
