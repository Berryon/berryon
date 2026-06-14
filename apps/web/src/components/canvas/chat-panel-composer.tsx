import { sendAgentMessage } from "@/lib/agent/agent-client";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useMoodboardStore } from "@/stores/use-moodboard-store";
import { PaperPlaneTiltIcon, SquareIcon } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ComposerContextRow } from "./chat-composer-context-row";
import { ComposerControlRow } from "./chat-composer-controls";
import {
  ChatComposerMentionMenu,
  type ComposerMentionAction,
  type ComposerMentionCandidate,
  type ComposerMentionTrigger,
  filterMentionCandidates,
  getComposerMentionTrigger,
} from "./chat-composer-mentions";
import {
  MAX_AGENT_REFERENCE_IMAGES,
  addReferenceImages,
  findReferenceImageIndex,
  getSelectedCanvasReferenceImages,
  isBlobReference,
} from "./chat-composer-references";
import { resolveReferenceImageUrls } from "./reference-image-resolver";
import type { RefImage } from "./reference-image-row";
import { createUploadingReferenceImage, uploadReferenceImageRefs } from "./reference-image-upload";

function getChatDraftStorageKey(projectId: string | null) {
  return projectId ? `berryon-chat-draft:${projectId}` : null;
}

export function ChatPanelComposer() {
  const editorRef = useAgentStore((s) => s.editorRef);
  const composerDraft = useAgentStore((s) => s.composerDraft);
  const projectId = useAIStore((s) => s.projectId);
  const { isWorking, interrupt, selectedShapeInfo, setComposerDraft } = useAgentStore();
  const activeMoodboardId = useMoodboardStore((s) =>
    projectId ? (s.activeByProject[projectId] ?? null) : null,
  );
  const enterPickRefImageModeForGeneration = useAIStore(
    (s) => s.enterPickRefImageModeForGeneration,
  );
  const queryClient = useQueryClient();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const referenceInputRef = useRef<HTMLInputElement>(null);
  const [referenceImages, setReferenceImages] = useState<RefImage[]>([]);
  const [mentionTrigger, setMentionTrigger] = useState<ComposerMentionTrigger | null>(null);
  const [activeMentionIndex, setActiveMentionIndex] = useState(0);
  const hasSelection = !!selectedShapeInfo;
  const canUseSelectedCanvasImages =
    !!editorRef && (selectedShapeInfo?.items.some((item) => item.type === "image") ?? false);
  const { t } = useTranslation("canvas");
  const draftStorageKey = useMemo(() => getChatDraftStorageKey(projectId), [projectId]);
  const selectedCanvasReferences = useMemo(() => {
    if (!editorRef || !selectedShapeInfo) return [];
    return getSelectedCanvasReferenceImages(editorRef);
  }, [editorRef, selectedShapeInfo]);
  const mentionCandidates = useMemo<ComposerMentionCandidate[]>(() => {
    const attached = referenceImages.map((refImage, index) => ({
      id: `attached-${refImage.id}`,
      label: t("chat.referenceMentionLabel", { index: index + 1 }),
      thumbnailUrl: refImage.src,
      refImage,
    }));
    const selected = selectedCanvasReferences
      .filter((refImage) => findReferenceImageIndex(referenceImages, refImage) === -1)
      .map((refImage, index) => ({
        id: `selected-${refImage.id}`,
        label: t("chat.canvasMentionLabel", { index: index + 1 }),
        subtitle: t("chat.addAsReference"),
        thumbnailUrl: refImage.src,
        refImage,
      }));
    return [...attached, ...selected];
  }, [referenceImages, selectedCanvasReferences, t]);
  const filteredMentionCandidates = useMemo(
    () => filterMentionCandidates(mentionCandidates, mentionTrigger?.query ?? ""),
    [mentionCandidates, mentionTrigger],
  );
  const showMentionMenu = Boolean(mentionTrigger && !isWorking && projectId && editorRef);
  const mentionOptionCount = showMentionMenu ? filteredMentionCandidates.length + 2 : 0;

  const addReferences = useCallback(
    (refs: RefImage[]) => {
      setReferenceImages((current) => {
        const next = addReferenceImages(current, refs);
        if (next.length === current.length && refs.length > 0) {
          toast.info(t("chat.referenceLimit", { count: MAX_AGENT_REFERENCE_IMAGES }));
        }
        return next;
      });
    },
    [t],
  );

  const removeReferenceImage = useCallback((id: string) => {
    setReferenceImages((current) => {
      const removed = current.find((ref) => ref.id === id);
      if (removed && isBlobReference(removed)) URL.revokeObjectURL(removed.src);
      return current.filter((ref) => ref.id !== id);
    });
  }, []);

  const handleUploadReference = useCallback(() => {
    referenceInputRef.current?.click();
  }, []);

  const handleReferenceFiles = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.currentTarget.files ?? []).filter((file) =>
        file.type.startsWith("image/"),
      );
      event.currentTarget.value = "";
      if (!projectId || files.length === 0) return;

      const slots = MAX_AGENT_REFERENCE_IMAGES - referenceImages.length;
      if (slots <= 0) {
        toast.info(t("chat.referenceLimit", { count: MAX_AGENT_REFERENCE_IMAGES }));
        return;
      }

      const nextRefs = files.slice(0, slots).map(createUploadingReferenceImage);
      addReferences(nextRefs);
      uploadReferenceImageRefs({
        projectId,
        refs: nextRefs,
        updateRefs: setReferenceImages,
        onError: (error) => {
          toast.error(error instanceof Error ? error.message : t("chat.referenceUploadFailed"));
        },
      });
    },
    [addReferences, projectId, referenceImages.length, t],
  );

  const handlePickReferenceFromCanvas = useCallback(() => {
    if (!editorRef) return;
    enterPickRefImageModeForGeneration((shapeId, src) => {
      addReferences([
        {
          id: `canvas-${shapeId}`,
          src,
          uploadedSrc: src,
          locked: false,
          status: "ready",
        },
      ]);
    });
  }, [addReferences, editorRef, enterPickRefImageModeForGeneration]);

  const handleUseSelectedCanvasReferences = useCallback(() => {
    if (!editorRef) return;
    const refs = getSelectedCanvasReferenceImages(editorRef);
    if (refs.length === 0) {
      toast.info(t("chat.noCanvasReferenceSelection"));
      return;
    }
    addReferences(refs);
  }, [addReferences, editorRef, t]);

  const refreshMentionTrigger = useCallback((value: string, caret: number | null) => {
    const trigger = getComposerMentionTrigger(value, caret ?? value.length);
    setMentionTrigger(trigger);
    setActiveMentionIndex(0);
  }, []);

  const replaceMentionTriggerText = useCallback(
    (replacement: string) => {
      if (!mentionTrigger) return;
      const before = composerDraft.slice(0, mentionTrigger.start);
      const after = composerDraft.slice(mentionTrigger.end);
      const nextDraft = `${before}${replacement}${after}`;
      const nextCaret = before.length + replacement.length;

      setComposerDraft(nextDraft);
      setMentionTrigger(null);
      window.requestAnimationFrame(() => {
        textareaRef.current?.focus();
        textareaRef.current?.setSelectionRange(nextCaret, nextCaret);
      });
    },
    [composerDraft, mentionTrigger, setComposerDraft],
  );

  const handleSelectMentionCandidate = useCallback(
    (candidate: ComposerMentionCandidate) => {
      let referenceIndex = findReferenceImageIndex(referenceImages, candidate.refImage);
      if (referenceIndex === -1) {
        if (referenceImages.length >= MAX_AGENT_REFERENCE_IMAGES) {
          toast.info(t("chat.referenceLimit", { count: MAX_AGENT_REFERENCE_IMAGES }));
          return;
        }
        addReferences([candidate.refImage]);
        referenceIndex = referenceImages.length;
      }

      replaceMentionTriggerText(
        `@${t("chat.referenceMentionLabel", { index: referenceIndex + 1 })} `,
      );
    },
    [addReferences, referenceImages, replaceMentionTriggerText, t],
  );

  const handleSelectMentionAction = useCallback(
    (action: ComposerMentionAction) => {
      replaceMentionTriggerText("");
      if (action === "upload") {
        handleUploadReference();
        return;
      }
      handlePickReferenceFromCanvas();
    },
    [handlePickReferenceFromCanvas, handleUploadReference, replaceMentionTriggerText],
  );

  const handleSelectActiveMentionOption = useCallback(() => {
    if (!showMentionMenu || mentionOptionCount === 0) return;
    const optionIndex = Math.min(activeMentionIndex, mentionOptionCount - 1);
    const candidate = filteredMentionCandidates[optionIndex];
    if (candidate) {
      handleSelectMentionCandidate(candidate);
      return;
    }

    const actionIndex = optionIndex - filteredMentionCandidates.length;
    handleSelectMentionAction(actionIndex === 0 ? "upload" : "pick");
  }, [
    activeMentionIndex,
    filteredMentionCandidates,
    handleSelectMentionAction,
    handleSelectMentionCandidate,
    mentionOptionCount,
    showMentionMenu,
  ]);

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
    if (referenceImages.some((ref) => ref.status === "uploading")) {
      toast.info(t("chat.referencesUploading"));
      return;
    }
    if (referenceImages.some((ref) => ref.status === "failed")) {
      toast.error(t("chat.referencesFailed"));
      return;
    }

    let referenceImageUrls: string[] = [];
    try {
      referenceImageUrls = resolveReferenceImageUrls(referenceImages);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("chat.referencesFailed"));
      return;
    }

    setComposerDraft("");
    setReferenceImages([]);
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
      referenceImages: referenceImageUrls,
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
    referenceImages,
    setComposerDraft,
    t,
  ]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (showMentionMenu && mentionOptionCount > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setActiveMentionIndex((index) => (index + 1) % mentionOptionCount);
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setActiveMentionIndex((index) => (index - 1 + mentionOptionCount) % mentionOptionCount);
          return;
        }
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault();
          handleSelectActiveMentionOption();
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          setMentionTrigger(null);
          return;
        }
      }

      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend, handleSelectActiveMentionOption, mentionOptionCount, showMentionMenu],
  );

  const handleInput = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setComposerDraft(e.target.value);
      const textarea = e.target;
      textarea.style.height = "auto";
      textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
      refreshMentionTrigger(textarea.value, textarea.selectionStart);
    },
    [refreshMentionTrigger, setComposerDraft],
  );

  return (
    <div className="px-3 pb-3 pt-2">
      <input
        ref={referenceInputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={handleReferenceFiles}
      />
      <div className="rounded-[14px] bg-muted/55 p-2 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)]">
        <ComposerContextRow
          referenceImages={referenceImages}
          onRemoveReferenceImage={removeReferenceImage}
        />
        <div className="mt-2 flex items-end gap-2">
          <div className="relative min-w-0 flex-1">
            {showMentionMenu ? (
              <ChatComposerMentionMenu
                candidates={filteredMentionCandidates}
                activeIndex={activeMentionIndex}
                onActiveIndexChange={setActiveMentionIndex}
                onSelectCandidate={handleSelectMentionCandidate}
                onSelectAction={handleSelectMentionAction}
              />
            ) : null}
            <textarea
              ref={textareaRef}
              value={composerDraft}
              onChange={handleInput}
              onKeyDown={handleKeyDown}
              onSelect={(event) =>
                refreshMentionTrigger(event.currentTarget.value, event.currentTarget.selectionStart)
              }
              placeholder={
                hasSelection ? t("chat.placeholderWithSelection") : t("chat.placeholderDefault")
              }
              rows={1}
              disabled={isWorking || !editorRef}
              className="min-h-[72px] w-full resize-none rounded-[12px] bg-background/[0.72] px-3 py-3 text-sm leading-relaxed text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:bg-background/90 focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
            />
          </div>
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
        <ComposerControlRow
          referenceDisabled={
            isWorking || !projectId || referenceImages.length >= MAX_AGENT_REFERENCE_IMAGES
          }
          canUseSelectedCanvasImages={canUseSelectedCanvasImages}
          onUploadReference={handleUploadReference}
          onPickReferenceFromCanvas={handlePickReferenceFromCanvas}
          onUseSelectedCanvasReferences={handleUseSelectedCanvasReferences}
        />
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
