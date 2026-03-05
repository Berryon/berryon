/**
 * ChatPanel
 * AI agent chat panel displayed on the right side of the canvas.
 * Collapsed: floating AI button in bottom-right.
 * Expanded: 360px wide panel with message list + input.
 */

import { useAgentMessages, useClearAgentMessages } from "@/hooks/use-agent-messages";
import { sendAgentMessage } from "@/lib/agent/agent-client";
import { CHARACTER_CARD_TYPE } from "@/lib/shapes/character-card/character-card-types";
import { type ChatMessage, useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useQueryClient } from "@tanstack/react-query";
import { Bot, Loader2, MousePointer, Send, Square, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEditor, useValue } from "tldraw";

// Floating trigger button (shown when panel is closed)
function ChatTriggerButton() {
  const { openPanel } = useAgentStore();

  return (
    <button
      type="button"
      onClick={openPanel}
      className="pointer-events-auto fixed bottom-6 right-6 z-[200] flex h-12 w-12 items-center justify-center rounded-full bg-violet-600 text-white shadow-lg transition-all hover:bg-violet-700 hover:shadow-xl active:scale-95"
      aria-label="Open AI Assistant"
    >
      <Bot className="h-6 w-6" />
    </button>
  );
}

// Message bubble component
function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
          isUser ? "bg-violet-600 text-white" : "bg-gray-100 text-gray-900"
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{message.content}</p>
      </div>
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
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-gray-400">
        <Bot className="h-10 w-10 text-gray-300" />
        <div>
          <p className="text-sm font-medium text-gray-500">AI 助手</p>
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
  const editor = useEditor();

  const selectedInfo = useValue(
    "selectedInfo",
    () => {
      const ids = editor.getSelectedShapeIds();
      if (ids.length === 0) return null;

      const labels: string[] = [];
      for (const id of ids) {
        const shape = editor.getShape(id);
        if (!shape) continue;
        if (shape.type === CHARACTER_CARD_TYPE) {
          const name = (shape.props as { name?: string }).name || "未命名";
          labels.push(name);
        } else {
          labels.push(shape.type);
        }
      }
      return { count: ids.length, labels };
    },
    [editor],
  );

  if (!selectedInfo) return null;

  const display =
    selectedInfo.labels.length <= 3
      ? selectedInfo.labels.join("、")
      : `${selectedInfo.labels.slice(0, 3).join("、")} 等 ${selectedInfo.count} 个`;

  return (
    <div className="flex items-center gap-1.5 border-b border-gray-100 px-4 py-2 text-xs text-violet-600">
      <MousePointer className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">
        已选中: <span className="font-medium">{display}</span>
      </span>
    </div>
  );
}

// Input area at the bottom
function ChatInput() {
  const editor = useEditor();
  const projectId = useAIStore((s) => s.projectId);
  const { isWorking, interrupt } = useAgentStore();
  const queryClient = useQueryClient();
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const hasSelection = useValue("hasSelection", () => editor.getSelectedShapeIds().length > 0, [
    editor,
  ]);

  const handleSend = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed || isWorking || !projectId) return;

    setInput("");

    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    await sendAgentMessage({
      editor,
      projectId,
      message: trimmed,
    });

    // Refresh cached messages after SSE completes
    queryClient.invalidateQueries({ queryKey: ["agent-messages", projectId] });
  }, [input, isWorking, projectId, editor, queryClient]);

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
    <div className="border-t border-gray-200 p-3">
      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          placeholder={hasSelection ? "对选中的元素说..." : "描述你的需求..."}
          rows={1}
          disabled={isWorking}
          className="flex-1 resize-none rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none transition-colors placeholder:text-gray-400 focus:border-violet-300 focus:ring-1 focus:ring-violet-200 disabled:opacity-50"
        />
        {isWorking ? (
          <button
            type="button"
            onClick={interrupt}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-500 text-white transition-colors hover:bg-red-600"
            aria-label="Stop generation"
          >
            <Square className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSend}
            disabled={!input.trim() || !projectId}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white transition-colors hover:bg-violet-700 disabled:opacity-40"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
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
    <div className="pointer-events-auto fixed bottom-4 right-4 top-16 z-[200] flex w-[360px] flex-col rounded-2xl border border-gray-200 bg-white shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-violet-600" />
          <span className="text-sm font-semibold text-gray-800">AI 助手</span>
          {isWorking && <Loader2 className="h-4 w-4 animate-spin text-violet-500" />}
        </div>
        <div className="flex items-center gap-1">
          {chatHistory.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
              aria-label="Clear chat history"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={closePanel}
            className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
            aria-label="Close panel"
          >
            <X className="h-4 w-4" />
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
 * Listens for script:generateStoryboard events and forwards them to the agent chat.
 * Must be rendered inside tldraw context to access useEditor().
 */
function StoryboardEventHandler() {
  const editor = useEditor();
  const projectId = useAIStore((s) => s.projectId);
  const { openPanel } = useAgentStore();
  const queryClient = useQueryClient();

  useEffect(() => {
    const handler = async (e: Event) => {
      const { shapeId, content, title } = (e as CustomEvent<{ shapeId: string; content: string; title: string }>).detail;
      if (!projectId) return;

      // Open panel so user can see the agent working
      openPanel();

      const message = `请将以下脚本解析为分镜序列。\n\nscriptShapeId: ${shapeId}\n\n标题：${title}\n\n${content}`;

      await sendAgentMessage({ editor, projectId, message });
      queryClient.invalidateQueries({ queryKey: ["agent-messages", projectId] });
    };

    window.addEventListener("script:generateStoryboard", handler);
    return () => window.removeEventListener("script:generateStoryboard", handler);
  }, [editor, projectId, openPanel, queryClient]);

  return null;
}

/**
 * ChatPanel entry point
 * Renders either the trigger button or expanded panel
 */
export function ChatPanel() {
  const isOpen = useAgentStore((s) => s.isOpen);

  return (
    <>
      <StoryboardEventHandler />
      {isOpen ? <ChatPanelExpanded /> : <ChatTriggerButton />}
    </>
  );
}
