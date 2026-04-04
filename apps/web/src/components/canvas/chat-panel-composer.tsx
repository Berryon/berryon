import { sendAgentMessage } from "@/lib/agent/agent-client";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { CursorIcon, PaperPlaneTiltIcon, SquareIcon } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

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

export function ChatPanelComposer() {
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
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    await sendAgentMessage({
      editor: editorRef,
      projectId,
      message: trimmed,
    });

    queryClient.invalidateQueries({ queryKey: ["agent-messages", projectId] });
  }, [editorRef, input, isWorking, projectId, queryClient]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  const handleInput = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const textarea = e.target;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
  }, []);

  return (
    <>
      <SelectionIndicator />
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
    </>
  );
}
