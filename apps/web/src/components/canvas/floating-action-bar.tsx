import { useSelectionState } from "@/hooks/use-selection-state";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  DEFAULT_MAX_IMAGE_SIZE,
  type ImageMeta,
  createInpaintPlaceholder,
  createPlaceholderShape,
  findNonOverlappingPosition,
  getPlaceholderDimensions,
  getVideoPlaceholderDimensions,
  removePlaceholderShape,
  updatePlaceholderWithImage,
  updatePlaceholderWithVideo,
} from "@/lib/image-assets";
import { resizePlaceholderShape, syncDraftPlaceholderAspectRatio } from "@/lib/placeholder-shape";
import { enhanceInpaintPrompt, enhancePrompt } from "@/lib/prompt-builder";
import { MAX_CONCURRENT_TASKS, useAIStore } from "@/stores/use-ai-store";
import { getImageModelConfig } from "@repo/shared";
import type { AIModel, AspectRatio, ImageSize } from "@repo/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor } from "tldraw";
import { FloatingActionBarSurface } from "./floating-action-bar-surface";

const MIN_BAR_WIDTH = 620;
const POSITION_GAP = 16;

export function FloatingActionBar() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { selection, screenPosition, isDragging } = useSelectionState();
  const {
    generatingTasks,
    generateImages,
    generateVideo,
    startGenerating,
    completeGenerating,
    failGenerating,
    currentModel,
    currentVideoModel,
    aspectRatio,
    videoAspectRatio,
    numberOfImages,
    editMode,
    inpaintTarget,
    exitInpaintMode,
    inpaintImage,
    isInpainting,
    mediaMode,
    setMediaMode,
    videoDuration,
    imageSize,
    setCurrentModel,
    setAspectRatio,
    setImageSize,
    setVideoAspectRatio,
  } = useAIStore();

  const [prompt, setPrompt] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // Inherit generation params from selected image
  useEffect(() => {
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
    if (selection.type === "single-placeholder") {
      setMediaMode(selection.mediaType);
    }
  }, [selection, setCurrentModel, setAspectRatio, setImageSize, setMediaMode]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setShowSettings(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const generatingCount = generatingTasks.size;
  const canStartNewTask = generatingCount < MAX_CONCURRENT_TASKS;
  const isVideo = mediaMode === "video";

  const getSelectedImageIds = useCallback((): string[] => {
    if (selection.type === "single-image") return [selection.shapeId];
    if (selection.type === "single-placeholder") return [selection.shapeId];
    if (selection.type === "multi-image") return selection.images.map((img) => img.id);
    return [];
  }, [selection]);

  const getSelectedImageUrls = useCallback((): string[] => {
    if (selection.type === "single-image") return [selection.image.src];
    if (selection.type === "multi-image") return selection.images.map((img) => img.src);
    return [];
  }, [selection]);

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
    if (!prompt.trim() || !canStartNewTask) return;

    const currentPrompt = prompt.trim();
    const currentAspectRatio = aspectRatio;
    const currentNumberOfImages = numberOfImages;

    // Collect reference image URLs before creating placeholders (no fetch, just URLs)
    const referenceImages = getSelectedImageUrls();

    const { width: placeholderWidth, height: placeholderHeight } =
      getPlaceholderDimensions(currentAspectRatio);
    const anchorShapeIds = getSelectedImageIds();
    const placeholders: Array<{ taskId: string; shapeId: string }> = [];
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
      const taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${i}`;
      const position = {
        x: lastPosition.x + i * (placeholderWidth + 20),
        y: lastPosition.y + placeholderHeight / 2,
        anchorLeft: true,
      };

      const shapeId =
        reusableDraft && i === 0
          ? reusableDraft.id
          : createPlaceholderShape(editor, {
              taskId,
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
            taskId,
            prompt: currentPrompt,
            modelId: currentModel.id,
            modelName: currentModel.name,
            aspectRatio: currentAspectRatio,
            imageSize,
            mediaType: "image",
          },
        });
      }

      placeholders.push({ taskId, shapeId });
      startGenerating(taskId, shapeId, currentPrompt);
    }

    setPrompt("");

    try {
      const result = await generateImages(
        enhancePrompt(currentPrompt),
        referenceImages.length > 0 ? referenceImages : undefined,
      );

      for (let i = 0; i < result.images.length && i < placeholders.length; i++) {
        const { imageUrl, imageId } = result.images[i];
        const { taskId, shapeId } = placeholders[i];
        await updatePlaceholderWithImage(editor, shapeId, imageUrl, imageId);
        completeGenerating(taskId, imageUrl, imageId);
      }

      requestCanvasSave();
    } catch (err) {
      console.error("Failed to generate images:", err);
      for (const { taskId, shapeId } of placeholders) {
        removePlaceholderShape(editor, shapeId);
        failGenerating(taskId);
      }
      toast.dismiss();
      toast.error(err instanceof Error ? err.message : t("actionBar.generateFailed"), {
        duration: Number.POSITIVE_INFINITY,
      });
    }
  };

  const handleGenerateVideo = async () => {
    if (!prompt.trim() || !canStartNewTask) return;

    const currentPrompt = prompt.trim();
    const { width: placeholderWidth, height: placeholderHeight } =
      getVideoPlaceholderDimensions(videoAspectRatio);
    const anchorShapeIds = getSelectedImageIds();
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

    const taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const shapeId =
      reusableDraft?.id ??
      createPlaceholderShape(editor, {
        taskId,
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
          taskId,
          prompt: currentPrompt,
          modelId: currentVideoModel.id,
          modelName: currentVideoModel.name,
          aspectRatio: videoAspectRatio,
          imageSize: "1K",
          mediaType: "video",
        },
      });
    }

    startGenerating(taskId, shapeId, currentPrompt);
    setPrompt("");

    let referenceImage: string | undefined;
    if (selection.type === "single-image") {
      const urls = getSelectedImageUrls();
      referenceImage = urls[0];
    }

    try {
      const { videoUrl, videoId } = await generateVideo(
        enhancePrompt(currentPrompt),
        referenceImage,
      );
      updatePlaceholderWithVideo(editor, shapeId, videoUrl, videoId);
      completeGenerating(taskId, videoUrl, videoId);
      requestCanvasSave();
    } catch (err) {
      console.error("Failed to generate video:", err);
      removePlaceholderShape(editor, shapeId);
      failGenerating(taskId);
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

    // Capture inpaint target data before exiting inpaint mode (exitInpaintMode clears it)
    const currentImageData = inpaintTarget.imageData;
    const originalShapeId = inpaintTarget.shapeId;
    const originalShape = editor.getShape(originalShapeId as TLShapeId);
    const origProps = originalShape?.props as { w: number; h: number } | undefined;
    const origW = origProps?.w || DEFAULT_MAX_IMAGE_SIZE;
    const origH = origProps?.h || DEFAULT_MAX_IMAGE_SIZE;

    // Create placeholder to the right of original, matching original dimensions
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
      completeGenerating(taskId, imageUrl, imageId);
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

  const getPlaceholder = () => {
    if (editMode === "inpaint") return t("actionBar.placeholderInpaint");
    if (isVideo) {
      return selection.type === "single-image"
        ? t("actionBar.placeholderVideoFromImage")
        : t("actionBar.placeholderVideo");
    }
    return selection.type === "single-placeholder"
      ? t("actionBar.placeholderImage")
      : t("actionBar.placeholderVariation");
  };

  const credits = isVideo ? currentVideoModel.credits : currentModel.credits * numberOfImages;

  const settingsSummary = isVideo
    ? `${videoAspectRatio} · ${videoDuration}s`
    : `${imageSize} · ${aspectRatio}${numberOfImages > 1 ? ` x${numberOfImages}` : ""}`;
  const referenceCount =
    selection.type === "single-image" ? 1 : selection.type === "multi-image" ? selection.count : 0;
  const contextLabel =
    editMode === "inpaint"
      ? t("actionBar.contextInpaint")
      : selection.type === "single-image" || selection.type === "multi-image"
        ? t("actionBar.contextReferenceEdit", { count: referenceCount })
        : selection.type === "single-placeholder"
          ? t("actionBar.contextContinueDraft")
          : t("actionBar.contextStartGenerate");

  return (
    <div
      ref={barRef}
      className="pointer-events-auto fixed z-[200]"
      style={{
        left: screenPosition.centerX,
        top,
        transform: "translateX(-50%)",
        minWidth: MIN_BAR_WIDTH,
        width: "min(680px, calc(100vw - 48px))",
      }}
    >
      <FloatingActionBarSurface
        selection={selection}
        editMode={editMode}
        mediaMode={mediaMode}
        setMediaMode={setMediaMode}
        prompt={prompt}
        setPrompt={setPrompt}
        handleKeyPress={handleKeyPress}
        getPlaceholder={getPlaceholder}
        contextLabel={contextLabel}
        settingsSummary={settingsSummary}
        showSettings={showSettings}
        setShowSettings={setShowSettings}
        settingsRef={settingsRef}
        handleImageAspectRatioChange={handleImageAspectRatioChange}
        handleVideoAspectRatioChange={handleVideoAspectRatioChange}
        generatingCount={generatingCount}
        canStartNewTask={canStartNewTask}
        isVideo={isVideo}
        isInpainting={isInpainting}
        credits={credits}
        handleGenerate={handleGenerate}
        handleInpaint={handleInpaint}
      />
    </div>
  );
}
