import { useGenerationHandlers } from "@/hooks/use-generation-handlers";
import { type MentionItem, useMentionItems } from "@/hooks/use-mention-items";
import { type SelectionState, useSelectionState } from "@/hooks/use-selection-state";
import { syncDraftPlaceholderAspectRatio } from "@/lib/placeholder-shape";
import { useAIStore } from "@/stores/use-ai-store";
import {
  selectActiveGenerationCount,
  useGenerationTaskStore,
} from "@/stores/use-generation-task-store";
import { getImageModelConfig, quoteImageCredits, quoteVideoCredits } from "@repo/shared";
import type { AIModel, AspectRatio, ImageSize } from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEditor } from "tldraw";
import { FloatingActionBarSurface } from "./floating-action-bar-surface";
import { getFloatingActionBarPlaceholder } from "./floating-action-bar-utils";
import type { RefImage } from "./reference-image-row";

const POSITION_GAP = 16;

export function FloatingActionBar() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { selection, screenPosition, isDragging } = useSelectionState();
  const selectionKey = useMemo(() => getSelectionKey(selection), [selection]);
  const {
    currentModel,
    currentVideoModel,
    aspectRatio,
    videoAspectRatio,
    numberOfImages,
    editMode,
    mediaMode,
    setMediaMode,
    videoDuration,
    imageSize,
    setCurrentModel,
    setAspectRatio,
    setImageSize,
    setVideoAspectRatio,
    enterPickRefImageModeForGeneration,
  } = useAIStore();
  const generatingCount = useGenerationTaskStore(selectActiveGenerationCount);

  const [prompt, setPrompt] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [manualRefImages, setManualRefImages] = useState<RefImage[]>([]);
  const settingsRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // Mention items from canvas (characters + named images)
  const mentionItems = useMentionItems();

  // Generation handlers (extracted hook)
  const {
    handleGenerate,
    handleInpaint,
    isVideo,
    isInpainting,
    editMode: currentEditMode,
  } = useGenerationHandlers({ selection, prompt, setPrompt, manualRefImages });

  // Submit handler for the prompt editor (Enter key)
  const handleSubmit = useCallback(() => {
    if (currentEditMode === "inpaint") handleInpaint();
    else handleGenerate();
  }, [currentEditMode, handleInpaint, handleGenerate]);

  // When a character mention is selected, add its reference images
  const handleMentionSelect = useCallback((item: MentionItem) => {
    if (item.type === "character" && item.referenceUrls?.length) {
      setManualRefImages((prev) => {
        const newRefs: RefImage[] = [];
        for (const url of item.referenceUrls ?? []) {
          const refId = `mention-${item.id}-${url}`;
          if (!prev.some((r) => r.id === refId)) {
            newRefs.push({ id: refId, src: url, locked: false });
          }
        }
        return newRefs.length > 0 ? [...prev, ...newRefs] : prev;
      });
    }
  }, []);

  // Clear manual refs on selection change
  // biome-ignore lint/correctness/useExhaustiveDependencies: selectionKey intentionally triggers reset
  useEffect(() => {
    setManualRefImages([]);
  }, [selectionKey]);

  // Inherit generation params when selected shapes change
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally keyed on selectionKey only
  useEffect(() => {
    if (!selectionKey) return;
    const image =
      selection.type === "single-image"
        ? selection.image
        : selection.type === "multi-image"
          ? selection.images[0]
          : null;
    const meta = image?.meta ?? (selection.type === "single-placeholder" ? selection.meta : null);
    if (!meta || meta.source === "uploaded") return;
    if (meta.modelId) {
      try {
        const config = getImageModelConfig(meta.modelId as AIModel);
        if (config) setCurrentModel(config);
      } catch {
        // Unknown model, skip
      }
    }
    if (meta.aspectRatio) setAspectRatio(meta.aspectRatio as AspectRatio);
    if (meta.imageSize) setImageSize(meta.imageSize as ImageSize);
    if (selection.type === "single-placeholder") setMediaMode(selection.mediaType);
  }, [selectionKey]);

  // Close settings on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setShowSettings(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // --- Build ref images list ---
  const buildRefImages = useCallback((): RefImage[] => {
    const locked: RefImage[] = [];
    if (selection.type === "single-image") {
      locked.push({ id: selection.shapeId, src: selection.image.src, locked: true });
    } else if (selection.type === "multi-image") {
      for (const img of selection.images.slice(0, 5)) {
        locked.push({ id: img.id, src: img.src, locked: true });
      }
    }
    return [...locked, ...manualRefImages];
  }, [selection, manualRefImages]);

  const handleRemoveRef = useCallback((id: string) => {
    setManualRefImages((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const handleUploadRef = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      setManualRefImages((prev) => [
        ...prev,
        {
          id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          src: url,
          locked: false,
        },
      ]);
    };
    input.click();
  }, []);

  const handlePickFromCanvas = useCallback(() => {
    enterPickRefImageModeForGeneration((pickedShapeId: string, src: string) => {
      setManualRefImages((prev) => {
        if (prev.some((r) => r.id === `canvas-${pickedShapeId}`)) return prev;
        return [...prev, { id: `canvas-${pickedShapeId}`, src, locked: false }];
      });
    });
  }, [enterPickRefImageModeForGeneration]);

  // --- Aspect ratio change handlers ---
  const handleImageAspectRatioChange = useCallback(
    (nextAspectRatio: AspectRatio) => {
      setAspectRatio(nextAspectRatio);
      if (selection.type !== "single-placeholder" || selection.mediaType !== "image") return;
      syncDraftPlaceholderAspectRatio(editor, selection.shapeId, {
        aspectRatio: nextAspectRatio,
        mediaType: "image",
      });
    },
    [editor, selection, setAspectRatio],
  );

  const handleVideoAspectRatioChange = useCallback(
    (nextAspectRatio: "16:9" | "9:16" | "1:1") => {
      setVideoAspectRatio(nextAspectRatio);
      if (selection.type !== "single-placeholder" || selection.mediaType !== "video") return;
      syncDraftPlaceholderAspectRatio(editor, selection.shapeId, {
        aspectRatio: nextAspectRatio,
        mediaType: "video",
      });
    },
    [editor, selection, setVideoAspectRatio],
  );

  const handleGenerateImage = async () => {
    if (!prompt.trim() || !projectId) return;

    const currentPrompt = prompt.trim();
    const currentAspectRatio = aspectRatio;
    const currentNumberOfImages = numberOfImages;

    const referenceImages = getSelectedImageUrls(selection);
    const { width: placeholderWidth, height: placeholderHeight } =
      getPlaceholderDimensions(currentAspectRatio);
    const anchorShapeIds = getSelectedImageIds(selection);
    const placeholders: Array<{ shapeId: string }> = [];
    const submittedShapeIds = new Set<string>();
    const reusableDraft =
      selection.type === "single-placeholder" && selection.mediaType === "image"
        ? editor.getShape(selection.shapeId as TLShapeId)
        : null;
    const lastPosition = findNonOverlappingPosition(
      editor,
      anchorShapeIds,
      placeholderWidth,
      placeholderHeight,
    );

    for (let i = 0; i < currentNumberOfImages; i++) {
      const pendingTaskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${i}`;
      const position = {
        x: lastPosition.x + i * (placeholderWidth + 20),
        y: lastPosition.y + placeholderHeight / 2,
        anchorLeft: true,
      };

      const shapeId =
        reusableDraft && i === 0
          ? reusableDraft.id
          : createPlaceholderShape(editor, {
              taskId: pendingTaskId,
              aspectRatio: currentAspectRatio,
              modelId: currentModel.id,
              modelName: currentModel.name,
              prompt: currentPrompt,
              imageSize,
              mediaType: "image",
              source: "generating",
              name: t("actionBar.imageCardName"),
              position,
            });

      if (reusableDraft && i === 0 && reusableDraft.type === "image") {
        resizePlaceholderShape(editor, reusableDraft.id, {
          aspectRatio: currentAspectRatio,
          mediaType: "image",
        });
        const draftMeta = reusableDraft.meta as ImageMeta | undefined;
        editor.updateShape({
          id: reusableDraft.id,
          type: "image",
          meta: {
            ...draftMeta,
            source: "generating",
            taskId: pendingTaskId,
            prompt: currentPrompt,
            modelId: currentModel.id,
            modelName: currentModel.name,
            aspectRatio: currentAspectRatio,
            imageSize,
            mediaType: "image",
          },
        });
      }

      placeholders.push({ shapeId });
    }

    setPrompt("");

    try {
      // Submit a single batch task with numberOfImages: N
      const task = await submitImageTask({
        projectId: projectId ?? "",
        prompt: enhancePrompt(currentPrompt),
        model: currentModel.id,
        aspectRatio: currentAspectRatio,
        imageSize,
        numberOfImages: currentNumberOfImages,
        referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
      });

      // Bind all placeholder shapes to this single task
      for (const { shapeId } of placeholders) {
        bindTask(task, shapeId);
        submittedShapeIds.add(shapeId);

        const shape = editor.getShape(shapeId as TLShapeId);
        if (shape?.type === "image") {
          const meta = shape.meta as ImageMeta | undefined;
          editor.updateShape({
            id: shapeId as TLShapeId,
            type: "image",
            meta: {
              ...meta,
              taskId: task.id,
            },
          });
        }
      }

      requestCanvasSave();
    } catch (err) {
      console.error("Failed to generate images:", err);
      for (const { shapeId } of placeholders) {
        if (submittedShapeIds.has(shapeId)) {
          continue;
        }
        removePlaceholderShape(editor, shapeId);
      }
      toast.dismiss();
      toast.error(err instanceof Error ? err.message : t("actionBar.generateFailed"), {
        duration: Number.POSITIVE_INFINITY,
      });
    }
  };

  const handleGenerateVideo = async () => {
    if (!prompt.trim() || !projectId) return;

    const currentPrompt = prompt.trim();
    const { width: placeholderWidth, height: placeholderHeight } =
      getVideoPlaceholderDimensions(videoAspectRatio);
    const anchorShapeIds = getSelectedImageIds(selection);
    const reusableDraft =
      selection.type === "single-placeholder" && selection.mediaType === "video"
        ? editor.getShape(selection.shapeId as TLShapeId)
        : null;
    const lastPosition = findNonOverlappingPosition(
      editor,
      anchorShapeIds,
      placeholderWidth,
      placeholderHeight,
    );

    const pendingTaskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const shapeId =
      reusableDraft?.id ??
      createPlaceholderShape(editor, {
        taskId: pendingTaskId,
        aspectRatio: videoAspectRatio,
        modelId: currentVideoModel.id,
        modelName: currentVideoModel.name,
        prompt: currentPrompt,
        imageSize: "1K",
        mediaType: "video",
        source: "generating",
        name: t("actionBar.videoCardName"),
        position: {
          x: lastPosition.x,
          y: lastPosition.y + placeholderHeight / 2,
          anchorLeft: true,
        },
      });

    if (reusableDraft && reusableDraft.type === "image") {
      resizePlaceholderShape(editor, reusableDraft.id, {
        aspectRatio: videoAspectRatio,
        mediaType: "video",
      });
      const draftMeta = reusableDraft.meta as ImageMeta | undefined;
      editor.updateShape({
        id: reusableDraft.id,
        type: "image",
        meta: {
          ...draftMeta,
          source: "generating",
          taskId: pendingTaskId,
          prompt: currentPrompt,
          modelId: currentVideoModel.id,
          modelName: currentVideoModel.name,
          aspectRatio: videoAspectRatio,
          imageSize: "1K",
          mediaType: "video",
        },
      });
    }
    setPrompt("");

    let referenceImage: string | undefined;
    if (selection.type === "single-image") {
      const urls = getSelectedImageUrls(selection);
      referenceImage = urls[0];
    }

    try {
      const task = await submitVideoTask({
        projectId: projectId ?? "",
        prompt: enhancePrompt(currentPrompt),
        model: currentVideoModel.id,
        aspectRatio: videoAspectRatio,
        duration: videoDuration,
        referenceImage,
      });
      bindTask(task, shapeId);

      const shape = editor.getShape(shapeId as TLShapeId);
      if (shape?.type === "image") {
        const meta = shape.meta as ImageMeta | undefined;
        editor.updateShape({
          id: shapeId as TLShapeId,
          type: "image",
          meta: {
            ...meta,
            taskId: task.id,
          },
        });
      }

      requestCanvasSave();
    } catch (err) {
      console.error("Failed to generate video:", err);
      removePlaceholderShape(editor, shapeId);
      toast.dismiss();
      toast.error(err instanceof Error ? err.message : t("actionBar.generateVideoFailed"), {
        duration: Number.POSITIVE_INFINITY,
      });
    }
  };

  const handleGenerate = () => {
    if (isVideo) handleGenerateVideo();
    else handleGenerateImage();
  };

  const handleInpaint = async () => {
    if (!prompt.trim() || !inpaintTarget || isInpainting) return;

    const currentPrompt = prompt.trim();
    const exportMask = (window as unknown as { __exportInpaintMask?: () => string })
      .__exportInpaintMask;
    if (!exportMask) return;

    const maskData = exportMask();
    if (!maskData) {
      alert(t("actionBar.missingMask"));
      return;
    }

    // Capture before exitInpaintMode clears it
    const currentImageData = inpaintTarget.imageData;
    const originalShape = editor.getShape(inpaintTarget.shapeId as TLShapeId);
    const origProps = originalShape?.props as { w: number; h: number } | undefined;
    const origW = origProps?.w || DEFAULT_MAX_IMAGE_SIZE;
    const origH = origProps?.h || DEFAULT_MAX_IMAGE_SIZE;
    const taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const shapeId = createInpaintPlaceholder(editor, {
      taskId,
      prompt: currentPrompt,
      width: origW,
      height: origH,
      x: (originalShape?.x || 0) + origW + 20,
      y: originalShape?.y || 0,
    });

    startGenerating(taskId, shapeId, currentPrompt);
    setPrompt("");
    exitInpaintMode();

    try {
      const { imageUrl, imageId } = await inpaintImage(
        currentImageData,
        maskData,
        enhanceInpaintPrompt(currentPrompt),
      );
      await updatePlaceholderWithImage(editor, shapeId, imageUrl, imageId);
      completeGenerating(taskId);
      requestCanvasSave();
    } catch (err) {
      console.error("Failed to inpaint image:", err);
      removePlaceholderShape(editor, shapeId);
      failGenerating(taskId);
      toast.dismiss();
      toast.error(err instanceof Error ? err.message : t("actionBar.inpaintFailed"), {
        duration: Number.POSITIVE_INFINITY,
      });
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (editMode === "inpaint") handleInpaint();
      else handleGenerate();
    }
  };

  const isVisible =
    (selection.type === "single-image" ||
      selection.type === "multi-image" ||
      selection.type === "single-placeholder") &&
    !isDragging &&
    (editMode === "normal" || editMode === "inpaint");
  if (!isVisible || !screenPosition) return null;

  const top = screenPosition.bottomY + POSITION_GAP;

  const credits = isVideo
    ? quoteVideoCredits({
        modelId: currentVideoModel.id,
        duration: videoDuration,
      }).finalCredits
    : quoteImageCredits({
        modelId: currentModel.id,
        imageSize,
        numberOfImages,
      }).finalCredits;

  const settingsSummary = isVideo
    ? `${videoAspectRatio} \u00B7 ${videoDuration}s`
    : `${imageSize} \u00B7 ${aspectRatio}${numberOfImages > 1 ? ` x${numberOfImages}` : ""}`;

  return (
    <div
      ref={barRef}
      className="pointer-events-auto fixed z-[200]"
      style={{
        left: screenPosition.centerX,
        top,
        transform: "translateX(-50%)",
        minWidth: 480,
        width: "min(560px, calc(100vw - 48px))",
      }}
      onWheel={(e) => {
        if (Math.abs(e.deltaX) > 0) e.preventDefault();
      }}
    >
      <FloatingActionBarSurface
        selection={selection}
        editMode={editMode}
        mediaMode={mediaMode}
        setMediaMode={setMediaMode}
        prompt={prompt}
        setPrompt={setPrompt}
        handleSubmit={handleSubmit}
        getPlaceholder={() => getFloatingActionBarPlaceholder(selection, editMode, isVideo, t)}
        settingsSummary={settingsSummary}
        showSettings={showSettings}
        setShowSettings={setShowSettings}
        settingsRef={settingsRef}
        handleImageAspectRatioChange={handleImageAspectRatioChange}
        handleVideoAspectRatioChange={handleVideoAspectRatioChange}
        generatingCount={generatingCount}
        isSelectedShapeGenerating={false}
        isVideo={isVideo}
        isInpainting={isInpainting}
        credits={credits}
        handleGenerate={handleGenerate}
        handleInpaint={handleInpaint}
        refImages={buildRefImages()}
        onRemoveRef={handleRemoveRef}
        onUploadRef={handleUploadRef}
        onPickFromCanvas={handlePickFromCanvas}
        mentionItems={mentionItems}
        onMentionSelect={handleMentionSelect}
      />
    </div>
  );
}

/** Build a deterministic key for selection identity tracking. */
function getSelectionKey(selection: SelectionState): string {
  switch (selection.type) {
    case "none":
      return "none";
    case "single-image":
      return `si:${selection.shapeId}`;
    case "single-video":
      return `sv:${selection.shapeId}`;
    case "single-placeholder":
      return `sp:${selection.shapeId}`;
    case "multi-image":
      return `mi:${selection.images.map((i) => i.id).join(",")}`;
    case "single-storyboard-table":
      return `st:${selection.shapeId}`;
    case "mixed":
      return `mx:${selection.count}`;
  }
}
