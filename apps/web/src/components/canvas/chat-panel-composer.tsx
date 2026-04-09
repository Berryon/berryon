import { sendAgentMessage } from "@/lib/agent/agent-client";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import {
  CaretUpIcon,
  FileTextIcon,
  LightningIcon,
  PaperPlaneTiltIcon,
  SquareIcon,
} from "@phosphor-icons/react";
import { quoteImageCredits, quoteVideoCredits } from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ModelSelect } from "./model-select";
import { SettingsPanel } from "./settings-panel";

function getChatDraftStorageKey(projectId: string | null) {
  return projectId ? `berryon-chat-draft:${projectId}` : null;
}

/** Capitalize first letter of a shape type for display */
function formatShapeType(type: string): string {
  if (type === "storyboard-table") return "Storyboard";
  return type.charAt(0).toUpperCase() + type.slice(1);
}

function ContextChip({ item }: { item: import("@/stores/use-agent-store").SelectedShapeItem }) {
  const [hovered, setHovered] = useState(false);
  const chipRef = useRef<HTMLSpanElement>(null);
  const [previewPos, setPreviewPos] = useState<{ x: number; y: number } | null>(null);

  const handleMouseEnter = useCallback(() => {
    if (!item.thumbnailUrl || !chipRef.current) return;
    const rect = chipRef.current.getBoundingClientRect();
    setPreviewPos({ x: rect.left + rect.width / 2, y: rect.top });
    setHovered(true);
  }, [item.thumbnailUrl]);

  return (
    <span
      ref={chipRef}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-background/80 py-0.5 pr-2.5 pl-0.5 text-xs text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)]"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setHovered(false)}
    >
      {item.thumbnailUrl ? (
        <img
          src={item.thumbnailUrl}
          alt={item.label}
          className="h-5 w-5 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted">
          <FileTextIcon className="h-3 w-3 text-muted-foreground" />
        </span>
      )}
      <span className="font-medium">{formatShapeType(item.type)}</span>

      {/* Hover preview — rendered with fixed position to escape overflow clipping */}
      {hovered && item.thumbnailUrl && previewPos && (
        <div
          className="pointer-events-none fixed z-[300]"
          style={{ left: previewPos.x, top: previewPos.y - 8, transform: "translate(-50%, -100%)" }}
        >
          <img
            src={item.thumbnailUrl}
            alt={item.label}
            className="h-32 w-32 rounded-xl border border-border/80 bg-popover object-cover shadow-lg"
          />
        </div>
      )}
    </span>
  );
}

function ComposerContextRow() {
  const selectedInfo = useAgentStore((s) => s.selectedShapeInfo);
  if (!selectedInfo) return null;

  return (
    <div className="scrollbar-hide flex items-center gap-1.5 overflow-x-auto border-b border-border/70 px-2 pb-2">
      {selectedInfo.items.map((item) => (
        <ContextChip key={item.id} item={item} />
      ))}
    </div>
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
    chatAspectRatio,
    setChatAspectRatio,
    chatVideoAspectRatio,
    setChatVideoAspectRatio,
    chatImageSize,
    setChatImageSize,
    chatNumberOfImages,
    setChatNumberOfImages,
    chatVideoDuration,
    setChatVideoDuration,
  } = useAgentStore();
  const [showSettings, setShowSettings] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setShowSettings(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isVideo = chatMediaMode === "video";
  const credits = isVideo
    ? quoteVideoCredits({ modelId: chatVideoModel.id, duration: chatVideoDuration }).finalCredits
    : quoteImageCredits({
        modelId: chatImageModel.id,
        imageSize: chatImageSize,
        numberOfImages: chatNumberOfImages,
      }).finalCredits;

  const settingsSummary = isVideo
    ? `${chatVideoAspectRatio} \u00B7 ${chatVideoDuration}s`
    : `${chatImageSize} \u00B7 ${chatAspectRatio}${chatNumberOfImages > 1 ? ` x${chatNumberOfImages}` : ""}`;

  const controlButtonClass =
    "bg-muted/65 text-muted-foreground hover:bg-accent/85 hover:text-foreground";
  const controlButtonActiveClass = "bg-background/95 text-foreground";

  return (
    <div className="flex items-center justify-between gap-1.5 border-t border-border/60 px-1 pt-2">
      <div className="flex items-center gap-1.5">
        <div className="relative" ref={settingsRef}>
          <button
            type="button"
            onClick={() => setShowSettings(!showSettings)}
            className={`flex h-7 items-center gap-1 rounded-[8px] px-2 text-[11px] transition-colors ${
              showSettings ? controlButtonActiveClass : controlButtonClass
            }`}
          >
            <span className="font-medium">{settingsSummary}</span>
            <CaretUpIcon className="h-3 w-3" />
          </button>
          {showSettings && (
            <SettingsPanel
              align="left"
              mediaMode={chatMediaMode}
              imageSettingsProps={{
                currentModel: chatImageModel,
                aspectRatio: chatAspectRatio,
                setAspectRatio: setChatAspectRatio,
                imageSize: chatImageSize,
                setImageSize: setChatImageSize,
                numberOfImages: chatNumberOfImages,
                setNumberOfImages: setChatNumberOfImages,
              }}
              videoSettingsProps={{
                currentVideoModel: chatVideoModel,
                videoAspectRatio: chatVideoAspectRatio,
                setVideoAspectRatio: setChatVideoAspectRatio,
                videoDuration: chatVideoDuration,
                setVideoDuration: setChatVideoDuration,
              }}
            />
          )}
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <LightningIcon className="h-3 w-3 text-yellow-400" weight="fill" />
          {credits}
        </span>
        <ModelSelect
          className="min-w-0 justify-between border-transparent bg-muted/70 text-[11px]"
          mediaMode={chatMediaMode}
          currentModel={chatImageModel}
          currentVideoModel={chatVideoModel}
          onModelChange={setChatImageModel}
          onVideoModelChange={setChatVideoModel}
          onMediaModeChange={setChatMediaMode}
        />
      </div>
    </div>
  );
}

export function ChatPanelComposer() {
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
    });

    queryClient.invalidateQueries({ queryKey: ["agent-messages", projectId] });
  }, [
    composerDraft,
    draftStorageKey,
    editorRef,
    isWorking,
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
