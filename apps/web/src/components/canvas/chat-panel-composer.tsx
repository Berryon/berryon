import { OptimizedCdnImage, VideoPosterImage } from "@/components/common/optimized-cdn-image";
import { MoodboardPicker } from "@/components/moodboards/moodboard-picker";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { sendAgentMessage } from "@/lib/agent/agent-client";
import { removeShapeFromCanvasSelection } from "@/lib/canvas-selection";
import { type SelectedShapeItem, useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useMoodboardStore } from "@/stores/use-moodboard-store";
import { FileTextIcon, PaperPlaneTiltIcon, SquareIcon, XIcon } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ModelSelect } from "./model-select";

function getChatDraftStorageKey(projectId: string | null) {
  return projectId ? `berryon-chat-draft:${projectId}` : null;
}

/** Capitalize first letter of a shape type for display */
function formatShapeType(type: string): string {
  if (type === "storyboard-table") return "Storyboard";
  return type.charAt(0).toUpperCase() + type.slice(1);
}

function ContextChip({
  item,
  onRemove,
}: {
  item: SelectedShapeItem;
  onRemove: (item: SelectedShapeItem) => void;
}) {
  const Thumbnail = item.type === "video" ? VideoPosterImage : OptimizedCdnImage;
  const { t } = useTranslation("canvas");
  const chipContent = (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-background/80 py-0.5 pr-3 pl-0.5 text-xs text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)]">
      {item.thumbnailUrl ? (
        <Thumbnail
          src={item.thumbnailUrl}
          preset="tiny"
          alt={item.label}
          className="h-5 w-5 shrink-0 rounded-full object-cover"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted">
          <FileTextIcon className="h-3 w-3 text-muted-foreground" />
        </span>
      )}
      <span className="font-medium">{formatShapeType(item.type)}</span>
    </span>
  );
  const removeButton = (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onRemove(item);
      }}
      className="-right-1 -top-1 absolute flex h-4 w-4 items-center justify-center rounded-full border border-border/80 bg-popover text-muted-foreground opacity-0 shadow-sm transition-opacity hover:bg-accent hover:text-foreground focus:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring group-focus-within:opacity-100 group-hover:opacity-100"
      aria-label={t("chat.removeSelectedContextItem", {
        label: item.label || formatShapeType(item.type),
      })}
    >
      <XIcon className="h-2.5 w-2.5" weight="bold" />
    </button>
  );

  if (!item.thumbnailUrl) {
    return (
      <span className="group relative inline-flex shrink-0">
        {chipContent}
        {removeButton}
      </span>
    );
  }

  return (
    <span className="group relative inline-flex shrink-0">
      <Tooltip delayDuration={200}>
        <TooltipTrigger asChild>{chipContent}</TooltipTrigger>
        <TooltipContent
          side="top"
          sideOffset={8}
          className="z-[300] overflow-hidden rounded-xl border border-border/80 bg-popover p-0 shadow-lg"
        >
          <Thumbnail
            src={item.thumbnailUrl}
            preset="small"
            alt={item.label}
            className="h-32 w-32 object-cover"
            loading="lazy"
            decoding="async"
          />
        </TooltipContent>
      </Tooltip>
      {removeButton}
    </span>
  );
}

function ComposerContextRow() {
  const selectedInfo = useAgentStore((s) => s.selectedShapeInfo);
  const editorRef = useAgentStore((s) => s.editorRef);
  const setSelectedShapeInfo = useAgentStore((s) => s.setSelectedShapeInfo);
  const { t } = useTranslation("canvas");
  const handleRemoveSelectionItem = useCallback(
    (item: SelectedShapeItem) => {
      if (!removeShapeFromCanvasSelection(editorRef, item.id)) return;
      const nextItems =
        selectedInfo?.items.filter((selectedItem) => selectedItem.id !== item.id) ?? [];
      setSelectedShapeInfo(
        nextItems.length > 0 ? { count: nextItems.length, items: nextItems } : null,
      );
    },
    [editorRef, selectedInfo, setSelectedShapeInfo],
  );

  if (!selectedInfo) return null;

  return (
    <TooltipProvider>
      <div
        aria-label={t("chat.selectedContextLabel")}
        className="flex items-center gap-1.5 border-b border-border/70 px-2 pb-2"
      >
        <div className="scrollbar-hide flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          {selectedInfo.items.map((item) => (
            <ContextChip key={item.id} item={item} onRemove={handleRemoveSelectionItem} />
          ))}
        </div>
      </div>
    </TooltipProvider>
  );
}

function ComposerControlRow() {
  const {
    chatMediaMode,
    setChatMediaMode,
    chatImageModel,
    setChatImageModel,
    chatVideoModel,
    setChatVideoModel,
    chatAutoModel,
    setChatAutoModel,
  } = useAgentStore();
  const projectId = useAIStore((s) => s.projectId);
  const { t } = useTranslation("canvas");

  return (
    <div className="flex items-center justify-between gap-2 border-t border-border/60 px-1 pt-2">
      <MoodboardPicker projectId={projectId} variant="composer" />
      <div className="flex min-w-0 items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={() => setChatAutoModel(!chatAutoModel)}
          className={`flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors ${
            chatAutoModel
              ? "bg-foreground/10 text-foreground"
              : "bg-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <span
            className={`inline-block h-2 w-2 rounded-full transition-colors ${
              chatAutoModel ? "bg-foreground" : "bg-muted-foreground/50"
            }`}
          />
          {t("chat.autoModel")}
        </button>
        {!chatAutoModel && (
          <ModelSelect
            className="min-w-0 justify-between border-transparent bg-muted/70 text-[11px]"
            mediaMode={chatMediaMode}
            currentModel={chatImageModel}
            currentVideoModel={chatVideoModel}
            onModelChange={setChatImageModel}
            onVideoModelChange={setChatVideoModel}
            onMediaModeChange={setChatMediaMode}
          />
        )}
      </div>
    </div>
  );
}

export function ChatPanelComposer() {
  const editorRef = useAgentStore((s) => s.editorRef);
  const composerDraft = useAgentStore((s) => s.composerDraft);
  const projectId = useAIStore((s) => s.projectId);
  const { isWorking, interrupt, selectedShapeInfo, setComposerDraft } = useAgentStore();
  const activeMoodboardId = useMoodboardStore((s) =>
    projectId ? (s.activeByProject[projectId] ?? null) : null,
  );
  const queryClient = useQueryClient();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const hasSelection = !!selectedShapeInfo;
  const { t } = useTranslation("canvas");
  const draftStorageKey = useMemo(() => getChatDraftStorageKey(projectId), [projectId]);

  useEffect(() => {
    if (!textareaRef.current || !editorRef) return;

    const frame = window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [editorRef]);

  useEffect(() => {
    if (!draftStorageKey) return;

    const savedDraft = window.localStorage.getItem(draftStorageKey);
    if (!savedDraft) return;

    setComposerDraft(savedDraft);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [draftStorageKey, setComposerDraft]);

  useEffect(() => {
    if (!draftStorageKey) return;
    if (!composerDraft.trim()) {
      window.localStorage.removeItem(draftStorageKey);
      return;
    }

    window.localStorage.setItem(draftStorageKey, composerDraft);
  }, [composerDraft, draftStorageKey]);

  const handleSend = useCallback(async () => {
    const trimmed = composerDraft.trim();
    if (!trimmed || isWorking || !projectId || !editorRef) return;

    setComposerDraft("");
    if (draftStorageKey) {
      window.localStorage.removeItem(draftStorageKey);
    }
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    await sendAgentMessage({
      editor: editorRef,
      projectId,
      message: trimmed,
      moodboardId: activeMoodboardId,
    });

    queryClient.invalidateQueries({ queryKey: ["agent-messages", projectId] });
  }, [
    composerDraft,
    draftStorageKey,
    editorRef,
    isWorking,
    activeMoodboardId,
    projectId,
    queryClient,
    setComposerDraft,
  ]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  const handleInput = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setComposerDraft(e.target.value);
      const textarea = e.target;
      textarea.style.height = "auto";
      textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
    },
    [setComposerDraft],
  );

  return (
    <div className="px-3 pb-3 pt-2">
      <div className="rounded-[14px] bg-muted/55 p-2 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)]">
        <ComposerContextRow />
        <div className="mt-2 flex items-end gap-2">
          <textarea
            ref={textareaRef}
            value={composerDraft}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            placeholder={
              hasSelection ? t("chat.placeholderWithSelection") : t("chat.placeholderDefault")
            }
            rows={1}
            disabled={isWorking || !editorRef}
            className="min-h-[72px] flex-1 resize-none rounded-[12px] bg-background/[0.72] px-3 py-3 text-sm leading-relaxed text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:bg-background/90 focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
          />
          {isWorking ? (
            <button
              type="button"
              onClick={interrupt}
              className="flex h-10 shrink-0 items-center justify-center gap-2 rounded-[12px] bg-background/90 px-3 text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label={t("chat.stopGeneration")}
            >
              <SquareIcon className="h-4 w-4" />
              <span className="text-xs font-medium">{t("chat.stopGenerationHint")}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSend}
              disabled={!composerDraft.trim() || !projectId || !editorRef}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-foreground text-background transition-colors hover:bg-foreground/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-40"
              aria-label={t("chat.sendMessage")}
            >
              <PaperPlaneTiltIcon className="h-4 w-4" />
            </button>
          )}
        </div>
        <ComposerControlRow />
        <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-muted-foreground">
          {isWorking ? (
            <>
              <span>{t("chat.workingLabel")}</span>
              <span>{t("chat.stopGenerationHint")}</span>
            </>
          ) : (
            <>
              <span>{t("chat.composerHint")}</span>
              <span>{t("chat.composerHintNewline")}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
