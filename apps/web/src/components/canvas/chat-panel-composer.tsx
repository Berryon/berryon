import { ShineBorder } from "@/components/ui/shine-border";
import { agentEventKeys } from "@/hooks/use-agent-events";
import { deriveMentionItemsFromRefs } from "@/hooks/use-mention-items";
import { sendAgentMessage } from "@/lib/agent/agent-client";
import { requestCanvasSave } from "@/lib/canvas-events";
import { generateNameFromPrompt } from "@/lib/card-name-utils";
import { clampImageParamsForModel } from "@/lib/generation-params";
import { createPlaceholderShape } from "@/lib/image-assets";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { useMoodboardStore } from "@/stores/use-moodboard-store";
import { UploadSimpleIcon } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  type ChangeEvent,
  type DragEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useValue } from "tldraw";
import { ComposerControlRow } from "./chat-composer-controls";
import { type SerializedComposerDocument, hasComposerContent } from "./chat-composer-document";
import { ChatComposerEditor, type ChatComposerEditorHandle } from "./chat-composer-editor";
import {
  MAX_AGENT_REFERENCE_IMAGES,
  addReferenceImages,
  getCanvasReferenceImage,
  getCanvasReferenceImages,
  getSelectedCanvasReferenceImages,
} from "./chat-composer-references";
import { extractGenerationPrompt, extractGenerationReferenceUrls } from "./chat-generation-prompt";
import { getChatModePlaceholderKey } from "./chat-mode-content";
import type { RefImage } from "./reference-image-row";
import { createUploadingReferenceImage, uploadReferenceImageFile } from "./reference-image-upload";

const EMPTY_DOCUMENT: SerializedComposerDocument = {
  content: [],
  text: "",
  references: [],
};

function isFileDrag(types: readonly string[]) {
  return types.includes("Files");
}

function getChatDraftStorageKey(projectId: string | null) {
  return projectId ? `berryon-chat-draft:${projectId}` : null;
}

export function ChatPanelComposer({ disabled = false }: { disabled?: boolean }) {
  const canvasEditor = useAgentStore((state) => state.editorRef);
  const composerDraft = useAgentStore((state) => state.composerDraft);
  const isWorking = useAgentStore((state) => state.isWorking);
  const interrupt = useAgentStore((state) => state.interrupt);
  const selectedShapeInfo = useAgentStore((state) => state.selectedShapeInfo);
  const setComposerDraft = useAgentStore((state) => state.setComposerDraft);
  const requestChatScrollToBottom = useAgentStore((state) => state.requestChatScrollToBottom);
  const projectId = useAIStore((state) => state.projectId);
  const enterPickRefImageModeForGeneration = useAIStore(
    (state) => state.enterPickRefImageModeForGeneration,
  );
  const activeMoodboardId = useMoodboardStore((state) =>
    projectId ? (state.activeByProject[projectId] ?? null) : null,
  );
  const chatComposerMode = useAgentStore((s) => s.chatComposerMode);
  const directImageModel = useAgentStore((s) => s.directImageModel);
  const directVideoModel = useAgentStore((s) => s.directVideoModel);
  const directImageAspectRatio = useAgentStore((s) => s.directImageAspectRatio);
  const directImageSize = useAgentStore((s) => s.directImageSize);
  const directImageCount = useAgentStore((s) => s.directImageCount);
  const directImageQuality = useAgentStore((s) => s.directImageQuality);
  const directImageWidth = useAgentStore((s) => s.directImageWidth);
  const directImageHeight = useAgentStore((s) => s.directImageHeight);
  const directMidjourneyOptions = useAgentStore((s) => s.directMidjourneyOptions);
  const directVideoAspectRatio = useAgentStore((s) => s.directVideoAspectRatio);
  const directVideoDuration = useAgentStore((s) => s.directVideoDuration);
  const directVideoResolution = useAgentStore((s) => s.directVideoResolution);
  const addMessageSegments = useAgentStore((s) => s.addMessageSegments);
  const addMessage = useAgentStore((s) => s.addMessage);
  const addGenerationTaskToLastAssistant = useAgentStore((s) => s.addGenerationTaskToLastAssistant);
  const submitImageTask = useGenerationTaskStore((s) => s.submitImageTask);
  const submitVideoTask = useGenerationTaskStore((s) => s.submitVideoTask);
  const bindTask = useGenerationTaskStore((s) => s.bindTask);
  const [document, setDocument] = useState(EMPTY_DOCUMENT);
  const composerEditorRef = useRef<ChatComposerEditorHandle>(null);
  const referenceInputRef = useRef<HTMLInputElement>(null);
  const referenceDragDepthRef = useRef(0);
  const captureCanvasSelectionRef = useRef(false);
  const lastPendingSelectionKeyRef = useRef<string | null>(null);
  const [isReferenceDragActive, setIsReferenceDragActive] = useState(false);
  const [isComposerFocused, setIsComposerFocused] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const queryClient = useQueryClient();
  const { t } = useTranslation("canvas");
  const draftStorageKey = useMemo(() => getChatDraftStorageKey(projectId), [projectId]);

  const selectedCanvasReferences = useMemo(() => {
    if (!canvasEditor || !selectedShapeInfo) return [];
    return getSelectedCanvasReferenceImages(canvasEditor);
  }, [canvasEditor, selectedShapeInfo]);
  const canvasReferenceImages = useValue(
    "agent composer mention candidates",
    () => (canvasEditor ? getCanvasReferenceImages(canvasEditor) : []),
    [canvasEditor],
  );
  const selectedCanvasReferenceKey = selectedCanvasReferences
    .map((reference) => `${reference.id}:${reference.uploadedSrc || reference.src}`)
    .join("|");
  const mentionItems = useMemo(() => {
    if (document.references.length >= MAX_AGENT_REFERENCE_IMAGES) return [];
    const attached = document.references
      .filter((reference) => reference.uploadState === "ready")
      .map((reference) => ({
        id: reference.id,
        src: reference.uploadedUrl || reference.url,
        uploadedSrc: reference.uploadedUrl || reference.url,
        name: reference.label,
        locked: false,
        status: "ready" as const,
      }));
    return deriveMentionItemsFromRefs(
      addReferenceImages(canvasReferenceImages, attached, Number.POSITIVE_INFINITY),
      t,
    );
  }, [canvasReferenceImages, document.references, t]);
  const canUseSelectedCanvasImages = selectedCanvasReferences.length > 0;
  const composerDisabled = disabled || isWorking || !canvasEditor;
  const canSend =
    !composerDisabled &&
    !isSubmitting &&
    !!projectId &&
    (hasComposerContent(document.content) || composerDraft.trim().length > 0);
  const hasModeSelection =
    chatComposerMode === "agent" ? Boolean(selectedShapeInfo) : selectedCanvasReferences.length > 0;
  const placeholderKey = getChatModePlaceholderKey(chatComposerMode, hasModeSelection);

  const handleDocumentChange = useCallback(
    (nextDocument: SerializedComposerDocument) => {
      setDocument(nextDocument);
      setComposerDraft(nextDocument.text);
    },
    [setComposerDraft],
  );

  const insertReferences = useCallback(
    (references: RefImage[]) => {
      const slots = MAX_AGENT_REFERENCE_IMAGES - document.references.length;
      if (slots <= 0) {
        toast.info(t("chat.referenceLimit", { count: MAX_AGENT_REFERENCE_IMAGES }));
        return;
      }
      composerEditorRef.current?.insertReferences(references.slice(0, slots));
      if (references.length > slots) {
        toast.info(t("chat.referenceLimit", { count: MAX_AGENT_REFERENCE_IMAGES }));
      }
    },
    [document.references.length, t],
  );

  const handleReferenceFiles = useCallback(
    (files: readonly File[]) => {
      const imageFiles = files.filter((file) => file.type.startsWith("image/"));
      if (!projectId || imageFiles.length === 0) return;

      const slots = MAX_AGENT_REFERENCE_IMAGES - document.references.length;
      if (slots <= 0) {
        toast.info(t("chat.referenceLimit", { count: MAX_AGENT_REFERENCE_IMAGES }));
        return;
      }
      const references = imageFiles.slice(0, slots).map(createUploadingReferenceImage);
      insertReferences(references);

      if (imageFiles.length > slots) {
        toast.info(t("chat.referenceLimit", { count: MAX_AGENT_REFERENCE_IMAGES }));
      }

      for (const reference of references) {
        const file = reference.file;
        if (!file) continue;
        void uploadReferenceImageFile({ projectId, file })
          .then((uploaded) => {
            composerEditorRef.current?.updateReference(reference.id, {
              url: uploaded.r2Url,
              uploadedUrl: uploaded.r2Url,
              uploadState: "ready",
            });
            URL.revokeObjectURL(reference.src);
          })
          .catch((error) => {
            composerEditorRef.current?.updateReference(reference.id, {
              uploadState: "failed",
            });
            toast.error(error instanceof Error ? error.message : t("chat.referenceUploadFailed"));
          });
      }
    },
    [document.references.length, insertReferences, projectId, t],
  );

  const handleReferenceInputChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.currentTarget.files ?? []);
      event.currentTarget.value = "";
      handleReferenceFiles(files);
    },
    [handleReferenceFiles],
  );

  const canAcceptReferenceDrop =
    !composerDisabled && !!projectId && document.references.length < MAX_AGENT_REFERENCE_IMAGES;

  const handleReferenceDragEnter = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (!isFileDrag(event.dataTransfer.types)) return;
      event.preventDefault();
      referenceDragDepthRef.current += 1;
      if (canAcceptReferenceDrop) setIsReferenceDragActive(true);
    },
    [canAcceptReferenceDrop],
  );

  const handleReferenceDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (!isFileDrag(event.dataTransfer.types)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = canAcceptReferenceDrop ? "copy" : "none";
    },
    [canAcceptReferenceDrop],
  );

  const handleReferenceDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(event.dataTransfer.types)) return;
    event.preventDefault();
    referenceDragDepthRef.current = Math.max(0, referenceDragDepthRef.current - 1);
    if (referenceDragDepthRef.current === 0) setIsReferenceDragActive(false);
  }, []);

  const handleReferenceDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (!isFileDrag(event.dataTransfer.types)) return;
      event.preventDefault();
      event.stopPropagation();
      referenceDragDepthRef.current = 0;
      setIsReferenceDragActive(false);
      if (composerDisabled || !projectId) return;
      handleReferenceFiles(Array.from(event.dataTransfer.files));
    },
    [composerDisabled, handleReferenceFiles, projectId],
  );

  const handlePickReferenceFromCanvas = useCallback(() => {
    if (!canvasEditor) return;
    captureCanvasSelectionRef.current = false;
    enterPickRefImageModeForGeneration((shapeId, src) => {
      const reference = getCanvasReferenceImage(canvasEditor, shapeId);
      insertReferences(
        reference
          ? [reference]
          : [{ id: `canvas-${shapeId}`, src, uploadedSrc: src, locked: false, status: "ready" }],
      );
    });
  }, [canvasEditor, enterPickRefImageModeForGeneration, insertReferences]);

  const handleUseSelectedCanvasReferences = useCallback(() => {
    if (selectedCanvasReferences.length === 0) {
      toast.info(t("chat.noCanvasReferenceSelection"));
      return;
    }
    captureCanvasSelectionRef.current = false;
    insertReferences(selectedCanvasReferences);
  }, [insertReferences, selectedCanvasReferences, t]);

  const handleDirectGenerationSend = useCallback(
    async (snapshot: SerializedComposerDocument) => {
      if (!projectId || !canvasEditor) return false;
      const prompt = extractGenerationPrompt(snapshot.content);
      if (!prompt) return false;

      const referenceImages = extractGenerationReferenceUrls(snapshot.references);
      const isVideo = chatComposerMode === "generate-video";
      const mediaType = isVideo ? "video" : "image";

      // User message with reference chips, mirroring agent-mode optimistic rendering
      const userSegments: Array<
        { type: "text"; content: string } | { type: "references"; items: unknown[] }
      > = [];
      const textParts = snapshot.content.filter((s) => s.type === "text");
      if (textParts.length > 0) {
        userSegments.push({
          type: "text",
          content: textParts
            .map((s) => (s.type === "text" ? s.content : ""))
            .join("")
            .trim(),
        });
      }
      if (snapshot.references.length > 0) {
        userSegments.push({
          type: "references",
          items: snapshot.references.map((reference, index) => ({
            id: `composer:${reference.id}`,
            source: "attached",
            mediaType: "image",
            url: reference.uploadedUrl || reference.url,
            label: reference.label || `Reference ${index + 1}`,
          })),
        });
      }

      try {
        let task:
          | Awaited<ReturnType<typeof submitImageTask>>
          | Awaited<ReturnType<typeof submitVideoTask>>;
        if (isVideo) {
          const model = directVideoModel;
          const referenceLimit = model.maxReferenceImages ?? 1;
          const limitedReferenceImages = referenceImages.slice(0, referenceLimit);
          if (limitedReferenceImages.length < referenceImages.length) {
            toast.info(t("actionBar.videoReferenceImagesTruncated", { count: referenceLimit }));
          }
          task = await submitVideoTask({
            projectId,
            prompt,
            model: model.id,
            aspectRatio: directVideoAspectRatio,
            duration: directVideoDuration,
            videoInputMode: limitedReferenceImages.length > 0 ? "reference" : "first-frame",
            referenceImages: limitedReferenceImages.length > 0 ? limitedReferenceImages : undefined,
            resolution: directVideoResolution,
            moodboardId: activeMoodboardId ?? undefined,
          });
        } else {
          const model = directImageModel;
          const clamped = clampImageParamsForModel(model, {
            aspectRatio: directImageAspectRatio,
            imageSize: directImageSize,
            numberOfImages: directImageCount,
            quality: directImageQuality,
            width: directImageWidth,
            height: directImageHeight,
            midjourneyOptions: directMidjourneyOptions,
          });
          task = await submitImageTask({
            projectId,
            prompt,
            model: model.id,
            aspectRatio: clamped.aspectRatio,
            imageSize: clamped.imageSize,
            numberOfImages: clamped.numberOfImages,
            quality: clamped.quality,
            width: clamped.width,
            height: clamped.height,
            midjourneyOptions: clamped.midjourneyOptions,
            referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
            moodboardId: activeMoodboardId ?? undefined,
          });
        }

        // Create placeholder on canvas
        const placeholderAspectRatio = isVideo ? directVideoAspectRatio : directImageAspectRatio;
        const generationModel = isVideo ? directVideoModel : directImageModel;
        const shapeId = createPlaceholderShape(canvasEditor, {
          taskId: task.id,
          aspectRatio: placeholderAspectRatio,
          modelId: generationModel.id,
          modelName: generationModel.name,
          prompt,
          imageSize: directImageSize,
          mediaType,
          name: generateNameFromPrompt(prompt, t("actionBar.imageCardName")),
        });
        bindTask(task, shapeId);
        requestCanvasSave();

        // Record in chat history
        addMessageSegments("user", userSegments as never);
        addMessage("assistant", "");
        addGenerationTaskToLastAssistant({
          taskId: task.id,
          mediaType,
          status: task.status,
          prompt,
          aspectRatio: placeholderAspectRatio,
          name: generateNameFromPrompt(prompt, t("actionBar.imageCardName")),
        });

        return true;
      } catch (error) {
        console.error("Failed direct generation:", error);
        toast.error(error instanceof Error ? error.message : t("actionBar.generateFailed"));
        return false;
      }
    },
    [
      activeMoodboardId,
      addGenerationTaskToLastAssistant,
      addMessage,
      addMessageSegments,
      bindTask,
      canvasEditor,
      chatComposerMode,
      directImageAspectRatio,
      directImageCount,
      directImageHeight,
      directImageModel,
      directImageQuality,
      directImageSize,
      directImageWidth,
      directMidjourneyOptions,
      directVideoAspectRatio,
      directVideoDuration,
      directVideoModel,
      directVideoResolution,
      projectId,
      submitImageTask,
      submitVideoTask,
      t,
    ],
  );

  const handleSend = useCallback(async () => {
    if (isSubmitting) return;
    if (composerDisabled || !projectId || !canvasEditor) return;
    const snapshot = composerEditorRef.current?.confirmPending();
    if (!snapshot || !hasComposerContent(snapshot.content)) return;
    if (snapshot.references.some((reference) => reference.uploadState === "uploading")) {
      toast.info(t("chat.referencesUploading"));
      return;
    }
    if (snapshot.references.some((reference) => reference.uploadState === "failed")) {
      toast.error(t("chat.referencesFailed"));
      return;
    }

    composerEditorRef.current?.clear();
    setDocument(EMPTY_DOCUMENT);
    setComposerDraft("");
    if (draftStorageKey) window.localStorage.removeItem(draftStorageKey);

    if (chatComposerMode === "generate-image" || chatComposerMode === "generate-video") {
      setIsSubmitting(true);
      try {
        const sent = await handleDirectGenerationSend(snapshot);
        if (!sent) return;
        queryClient.invalidateQueries({ queryKey: ["agent-messages", projectId] });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    requestChatScrollToBottom();

    const sent = await sendAgentMessage({
      editor: canvasEditor,
      projectId,
      content: snapshot.content,
      moodboardId: activeMoodboardId,
    });
    if (!sent) return;

    queryClient.invalidateQueries({ queryKey: ["agent-messages", projectId] });
    queryClient.invalidateQueries({ queryKey: agentEventKeys.detail(projectId) });
  }, [
    activeMoodboardId,
    canvasEditor,
    chatComposerMode,
    composerDisabled,
    draftStorageKey,
    handleDirectGenerationSend,
    isSubmitting,
    projectId,
    queryClient,
    requestChatScrollToBottom,
    setComposerDraft,
    t,
  ]);

  useEffect(() => {
    if (!captureCanvasSelectionRef.current) return;
    if (lastPendingSelectionKeyRef.current === selectedCanvasReferenceKey) return;
    lastPendingSelectionKeyRef.current = selectedCanvasReferenceKey;
    composerEditorRef.current?.replacePendingReferences(selectedCanvasReferences);
  }, [selectedCanvasReferenceKey, selectedCanvasReferences]);

  useEffect(() => {
    if (!canvasEditor || disabled) return;
    const frame = window.requestAnimationFrame(() => composerEditorRef.current?.focus("end"));
    return () => window.cancelAnimationFrame(frame);
  }, [canvasEditor, disabled]);

  useEffect(() => {
    if (!draftStorageKey) return;
    const savedDraft = window.localStorage.getItem(draftStorageKey);
    if (savedDraft) setComposerDraft(savedDraft);
  }, [draftStorageKey, setComposerDraft]);

  useEffect(() => {
    if (!draftStorageKey) return;
    if (composerDraft.trim()) {
      window.localStorage.setItem(draftStorageKey, composerDraft);
    } else {
      window.localStorage.removeItem(draftStorageKey);
    }
  }, [composerDraft, draftStorageKey]);

  return (
    <div className="px-3 pb-3 pt-2">
      <input
        ref={referenceInputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={handleReferenceInputChange}
      />
      <div
        data-agent-composer-shell
        onDragEnter={handleReferenceDragEnter}
        onDragOver={handleReferenceDragOver}
        onDragLeave={handleReferenceDragLeave}
        onDrop={handleReferenceDrop}
        onFocusCapture={() => setIsComposerFocused(true)}
        onBlurCapture={() => setIsComposerFocused(false)}
        className="relative overflow-hidden rounded-[24px] border border-border bg-background/[0.74] shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04),0_18px_42px_hsl(var(--background)/0.46)] transition-colors focus-within:border-ring/80 focus-within:ring-1 focus-within:ring-ring/25"
      >
        {chatComposerMode === "agent" && isComposerFocused ? (
          <ShineBorder
            className="z-10"
            shineColor={["#1da1f2", "#3490dc", "#adfa1d", "#ff6154"]}
            duration={6}
          />
        ) : null}
        <div className="relative min-h-[138px] px-4 pb-2 pt-4">
          <ChatComposerEditor
            ref={composerEditorRef}
            value={composerDraft}
            disabled={composerDisabled}
            mentionItems={mentionItems}
            getReferenceLabel={(index) => t("chat.referenceMentionLabel", { index })}
            placeholder={`${t(placeholderKey)} ${t("chat.composerHintNewline")}`}
            onChange={handleDocumentChange}
            onBlur={() => {
              captureCanvasSelectionRef.current = true;
              lastPendingSelectionKeyRef.current = null;
            }}
            onFocus={() => {
              captureCanvasSelectionRef.current = false;
            }}
            onSubmit={() => void handleSend()}
          />
        </div>
        <ComposerControlRow
          currentPrompt={document.text}
          hasReferenceImages={document.references.length > 0}
          referenceDisabled={
            composerDisabled ||
            !projectId ||
            document.references.length >= MAX_AGENT_REFERENCE_IMAGES
          }
          canUseSelectedCanvasImages={canUseSelectedCanvasImages}
          onInsertMentionTrigger={() => composerEditorRef.current?.insertMentionTrigger()}
          onInsertPrompt={(prompt) => composerEditorRef.current?.insertText(prompt)}
          onUploadReference={() => referenceInputRef.current?.click()}
          onPickReferenceFromCanvas={handlePickReferenceFromCanvas}
          onUseSelectedCanvasReferences={handleUseSelectedCanvasReferences}
          isWorking={isWorking}
          canSend={canSend}
          onSend={() => void handleSend()}
          onInterrupt={interrupt}
        />
        {isReferenceDragActive ? (
          <div
            data-agent-reference-drop-overlay
            className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-[24px] border border-dashed border-ring bg-background/95 text-xs font-medium text-foreground shadow-sm backdrop-blur-sm"
          >
            <UploadSimpleIcon className="h-5 w-5 text-muted-foreground" />
            <span>{t("chat.dropReferenceImages")}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
