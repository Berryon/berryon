import { OptimizedCdnImage, VideoPosterImage } from "@/components/common/optimized-cdn-image";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { sendAgentMessage } from "@/lib/agent/agent-client";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { FileTextIcon, PaperPlaneTiltIcon, SquareIcon } from "@phosphor-icons/react";
import type { BrandContext } from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ModelSelect } from "./model-select";

interface ChatPanelComposerProps {
  brandContext?: BrandContext | null;
}

function getChatDraftStorageKey(projectId: string | null) {
  return projectId ? `berryon-chat-draft:${projectId}` : null;
}

/** Capitalize first letter of a shape type for display */
function formatShapeType(type: string): string {
  if (type === "storyboard-table") return "Storyboard";
  return type.charAt(0).toUpperCase() + type.slice(1);
}

function ContextChip({ item }: { item: import("@/stores/use-agent-store").SelectedShapeItem }) {
  const Thumbnail = item.type === "video" ? VideoPosterImage : OptimizedCdnImage;
  const chip = (
    <span className="inline-flex cursor-pointer shrink-0 items-center gap-1.5 rounded-full bg-background/80 py-0.5 pr-2.5 pl-0.5 text-xs text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)]">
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

  if (!item.thumbnailUrl) return chip;

  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>{chip}</TooltipTrigger>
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
  );
}

function ComposerContextRow() {
  const selectedInfo = useAgentStore((s) => s.selectedShapeInfo);
  const { t } = useTranslation("canvas");
  if (!selectedInfo) return null;

  return (
    <TooltipProvider>
      <div
        aria-label={t("chat.selectedContextLabel")}
        className="scrollbar-hide flex items-center gap-1.5 overflow-x-auto border-b border-border/70 px-2 pb-2"
      >
        {selectedInfo.items.map((item) => (
          <ContextChip key={item.id} item={item} />
        ))}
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
  const { t } = useTranslation("canvas");

  return (
    <div className="flex items-center justify-end gap-1.5 border-t border-border/60 px-1 pt-2">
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
  );
}

export function ChatPanelComposer({ brandContext = null }: ChatPanelComposerProps) {
  const editorRef = useAgentStore((s) => s.editorRef);
  const composerDraft = useAgentStore((s) => s.composerDraft);
  const projectId = useAIStore((s) => s.projectId);
  const { isWorking, interrupt, selectedShapeInfo, setComposerDraft } = useAgentStore();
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
      brandContext,
    });

    queryClient.invalidateQueries({ queryKey: ["agent-messages", projectId] });
  }, [
    composerDraft,
    draftStorageKey,
    editorRef,
    isWorking,
    brandContext,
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
