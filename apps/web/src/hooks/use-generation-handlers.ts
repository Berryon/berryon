import {
  getSelectedImageIds,
  getSelectedImageUrls,
} from "@/components/canvas/floating-action-bar-utils";
import type { RefImage } from "@/components/canvas/reference-image-row";
import type { SelectionState } from "@/hooks/use-selection-state";
import { normalizeAspectRatio } from "@/lib/aspect-ratio";
import { requestCanvasSave } from "@/lib/canvas-events";
import { generateNameFromPrompt } from "@/lib/card-name-utils";
import { writeGenerationBinding } from "@/lib/generation-binding";
import {
  type GenerationParams,
  getVideoInputReferenceLimit,
  getVideoRequestResolution,
} from "@/lib/generation-params";
import { logHomeGenerationHandoff } from "@/lib/home-generation-handoff-debug";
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
} from "@/lib/image-assets";
import { resizePlaceholderShape } from "@/lib/placeholder-shape";
import { enhanceInpaintPrompt, enhancePrompt } from "@/lib/prompt-builder";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor } from "tldraw";

interface UseGenerationHandlersArgs {
  selection: SelectionState;
  prompt: string;
  setPrompt: (value: string) => void;
  manualRefImages: RefImage[];
  videoRefImages?: RefImage[];
  generationParams: GenerationParams;
}

export function useGenerationHandlers({
  selection,
  prompt,
  setPrompt,
  manualRefImages,
  videoRefImages,
  generationParams,
}: UseGenerationHandlersArgs) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const {
    startGenerating,
    completeGenerating,
    failGenerating,
    projectId,
    editMode,
    inpaintTarget,
    exitInpaintMode,
    inpaintImage,
    isInpainting,
  } = useAIStore();
  const bindTask = useGenerationTaskStore((state) => state.bindTask);
  const submitImageTask = useGenerationTaskStore((state) => state.submitImageTask);
  const submitVideoTask = useGenerationTaskStore((state) => state.submitVideoTask);
  const hasShownVideoRefsTruncatedToast = useRef(false);

  const {
    currentModel,
    currentVideoModel,
    aspectRatio,
    videoAspectRatio,
    numberOfImages,
    mediaMode,
    videoInputMode,
    videoDuration,
    videoResolution,
    imageSize,
    quality,
    width,
    height,
  } = generationParams;
  const isVideo = mediaMode === "video";

  const handleGenerateImage = async (): Promise<boolean> => {
    logHomeGenerationHandoff("handleGenerate.image.enter", {
      mediaMode,
      modelId: currentModel.id,
      projectId,
      promptLength: prompt.trim().length,
    });
    if (!prompt.trim() || !projectId) {
      logHomeGenerationHandoff("handleGenerate.image.blocked", {
        hasProjectId: Boolean(projectId),
        promptLength: prompt.trim().length,
      });
      return false;
    }

    const currentPrompt = prompt.trim();
    const currentAspectRatio = aspectRatio;
    const currentNumberOfImages = numberOfImages;
    const currentQuality = quality;
    const currentWidth = width;
    const currentHeight = height;
    // For supportsCustomDimensions models (gpt-image-2), shape geometry
    // follows the actual W/H the user picked, NOT the vestigial enum
    // aspectRatio (which stays "1:1" regardless). `geomAspectRatio` drives
    // placeholder sizing + stored shape meta; `currentAspectRatio` remains
    // the schema-valid enum value sent to the backend.
    const geomAspectRatio =
      currentModel.supportsCustomDimensions && currentWidth && currentHeight
        ? normalizeAspectRatio(`${currentWidth}:${currentHeight}`)
        : currentAspectRatio;

    // Clear synchronously so the button disables immediately (re-click
    // defense per R13). Runs BEFORE the try block because it's the spec'd
    // UX contract — a throw inside the try shouldn't resurrect the old
    // prompt, we want the user to have to re-type intentionally.
    setPrompt("");

    try {
      // Collect reference images: locked (from selection) + manual
      const lockedUrls = getSelectedImageUrls(selection);
      const manualUrls = manualRefImages.map((r) => r.src);
      const referenceImages = [...lockedUrls, ...manualUrls];
      logHomeGenerationHandoff("handleGenerate.image.references", {
        lockedCount: lockedUrls.length,
        manualCount: manualUrls.length,
        projectId,
      });

      // Pre-compute layout before async gap
      const { width: placeholderWidth, height: placeholderHeight } =
        getPlaceholderDimensions(geomAspectRatio);
      const anchorShapeIds = getSelectedImageIds(selection);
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

      // Submit first — get real UUID from server
      logHomeGenerationHandoff("handleGenerate.image.submitTask", {
        aspectRatio: currentAspectRatio,
        imageSize,
        modelId: currentModel.id,
        numberOfImages: currentNumberOfImages,
        projectId,
        quality: currentQuality ?? null,
        referenceCount: referenceImages.length,
      });
      const task = await submitImageTask({
        projectId: projectId ?? "",
        prompt: enhancePrompt(currentPrompt),
        model: currentModel.id,
        aspectRatio: currentAspectRatio,
        imageSize,
        numberOfImages: currentNumberOfImages,
        referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
        quality: currentQuality,
        width: currentWidth,
        height: currentHeight,
      });
      logHomeGenerationHandoff("handleGenerate.image.submitTask.success", {
        projectId,
        status: task.status,
        taskId: task.id,
      });

      // Now create shapes with real task ID
      for (let i = 0; i < currentNumberOfImages; i++) {
        const position = {
          x: lastPosition.x + i * (placeholderWidth + 20),
          y: lastPosition.y + placeholderHeight / 2,
          anchorLeft: true,
        };

        // Check if reusable draft still exists (may have been deleted during API call)
        const draftStillExists =
          reusableDraft && i === 0 ? editor.getShape(reusableDraft.id) : null;

        let shapeId: string;
        if (draftStillExists) {
          shapeId = draftStillExists.id;
          resizePlaceholderShape(editor, draftStillExists.id, {
            aspectRatio: geomAspectRatio,
            mediaType: "image",
          });
          const draftMeta = draftStillExists.meta as ImageMeta | undefined;
          editor.updateShape({
            id: draftStillExists.id,
            type: "image",
            meta: writeGenerationBinding(
              {
                ...draftMeta,
                source: "generating",
                taskId: task.id,
                prompt: currentPrompt,
                modelId: currentModel.id,
                modelName: currentModel.name,
                aspectRatio: geomAspectRatio,
                imageSize,
                quality: currentQuality,
                requestedWidth: currentWidth,
                requestedHeight: currentHeight,
                mediaType: "image",
                name: generateNameFromPrompt(currentPrompt, t("actionBar.imageCardName")),
              },
              {
                version: 1,
                taskId: task.id,
                outputIndex: i,
                status: "pending",
                mediaType: "image",
              },
            ),
          });
        } else {
          shapeId = createPlaceholderShape(editor, {
            taskId: task.id,
            aspectRatio: geomAspectRatio,
            modelId: currentModel.id,
            modelName: currentModel.name,
            prompt: currentPrompt,
            imageSize,
            quality: currentQuality,
            requestedWidth: currentWidth,
            requestedHeight: currentHeight,
            outputIndex: i,
            mediaType: "image",
            source: "generating",
            position,
          });
        }

        bindTask(task, shapeId);
      }
      requestCanvasSave();

      // Clear selection so floating bars disappear after generation starts
      editor.selectNone();
      return true;
    } catch (err) {
      logHomeGenerationHandoff("handleGenerate.image.error", {
        error: err instanceof Error ? err.message : String(err),
        projectId,
      });
      console.error("Failed to generate images:", err);
      toast.dismiss();
      toast.error(err instanceof Error ? err.message : t("actionBar.generateFailed"), {
        duration: Number.POSITIVE_INFINITY,
      });
      return false;
    }
  };

  const handleGenerateVideo = async (): Promise<boolean> => {
    logHomeGenerationHandoff("handleGenerate.video.enter", {
      mediaMode,
      modelId: currentVideoModel.id,
      projectId,
      promptLength: prompt.trim().length,
    });
    if (!prompt.trim() || !projectId) {
      logHomeGenerationHandoff("handleGenerate.video.blocked", {
        hasProjectId: Boolean(projectId),
        promptLength: prompt.trim().length,
      });
      return false;
    }

    const currentPrompt = prompt.trim();
    const fallbackRefImages = [
      ...getSelectedImageUrls(selection),
      ...manualRefImages.map((r) => r.src),
    ];
    const allReferenceImages = videoRefImages?.map((r) => r.src) ?? fallbackRefImages;
    const referenceLimit = getVideoInputReferenceLimit(currentVideoModel, videoInputMode);
    const limitedReferenceImages = allReferenceImages.slice(0, referenceLimit);

    if (videoInputMode === "start-end" && limitedReferenceImages.length < 2) {
      toast.info(t("actionBar.startEndFramesRequired"));
      return false;
    }

    // Clear synchronously before any work — re-click defense per R13.
    setPrompt("");

    try {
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

      const referenceImages = videoInputMode === "start-end" ? [] : limitedReferenceImages;
      if (
        allReferenceImages.length > referenceImages.length &&
        videoInputMode !== "start-end" &&
        !hasShownVideoRefsTruncatedToast.current
      ) {
        toast.info(t("actionBar.videoReferenceImagesTruncated", { count: referenceLimit }));
        hasShownVideoRefsTruncatedToast.current = true;
      }

      const requestResolution = getVideoRequestResolution(currentVideoModel, videoResolution);

      // Submit first — get real UUID from server
      logHomeGenerationHandoff("handleGenerate.video.submitTask", {
        aspectRatio: videoAspectRatio,
        duration: videoDuration,
        inputMode: videoInputMode,
        modelId: currentVideoModel.id,
        projectId,
        referenceCount: referenceImages.length,
        resolution: requestResolution ?? null,
      });
      const task = await submitVideoTask({
        projectId: projectId ?? "",
        prompt: enhancePrompt(currentPrompt),
        model: currentVideoModel.id,
        aspectRatio: videoAspectRatio,
        duration: videoDuration,
        videoInputMode,
        referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
        startImage: videoInputMode === "start-end" ? limitedReferenceImages[0] : undefined,
        endImage: videoInputMode === "start-end" ? limitedReferenceImages[1] : undefined,
        ...(requestResolution ? { resolution: requestResolution } : {}),
      });
      logHomeGenerationHandoff("handleGenerate.video.submitTask.success", {
        projectId,
        status: task.status,
        taskId: task.id,
      });

      // Check if reusable draft still exists after async gap
      const draftStillExists = reusableDraft ? editor.getShape(reusableDraft.id) : null;

      let shapeId: string;
      if (draftStillExists) {
        shapeId = draftStillExists.id;
        resizePlaceholderShape(editor, draftStillExists.id, {
          aspectRatio: videoAspectRatio,
          mediaType: "video",
        });
        const draftMeta = draftStillExists.meta as ImageMeta | undefined;
        editor.updateShape({
          id: draftStillExists.id,
          type: "image",
          meta: writeGenerationBinding(
            {
              ...draftMeta,
              source: "generating",
              taskId: task.id,
              prompt: currentPrompt,
              modelId: currentVideoModel.id,
              modelName: currentVideoModel.name,
              aspectRatio: videoAspectRatio,
              imageSize: "1K",
              duration: videoDuration,
              resolution: requestResolution,
              mediaType: "video",
              name: generateNameFromPrompt(currentPrompt, t("actionBar.videoCardName")),
            },
            {
              version: 1,
              taskId: task.id,
              outputIndex: 0,
              status: "pending",
              mediaType: "video",
            },
          ),
        });
      } else {
        shapeId = createPlaceholderShape(editor, {
          taskId: task.id,
          outputIndex: 0,
          aspectRatio: videoAspectRatio,
          modelId: currentVideoModel.id,
          modelName: currentVideoModel.name,
          prompt: currentPrompt,
          imageSize: "1K",
          duration: videoDuration,
          resolution: requestResolution,
          mediaType: "video",
          source: "generating",
          position: {
            x: lastPosition.x,
            y: lastPosition.y + placeholderHeight / 2,
            anchorLeft: true,
          },
        });
      }

      bindTask(task, shapeId);
      requestCanvasSave();

      // Clear selection so floating bars disappear after generation starts
      editor.selectNone();
      return true;
    } catch (err) {
      logHomeGenerationHandoff("handleGenerate.video.error", {
        error: err instanceof Error ? err.message : String(err),
        projectId,
      });
      console.error("Failed to generate video:", err);
      toast.dismiss();
      toast.error(err instanceof Error ? err.message : t("actionBar.generateVideoFailed"), {
        duration: Number.POSITIVE_INFINITY,
      });
      return false;
    }
  };

  // Fire-and-forget: caller does not await. The internal promises still run
  // to completion, but no component state is touched after submit returns.
  // Errors surface via toast.error from inside the submit functions.
  const handleGenerate = async (): Promise<boolean> => {
    logHomeGenerationHandoff("handleGenerate.enter", {
      isVideo,
      mediaMode,
      projectId,
      promptLength: prompt.trim().length,
    });
    if (isVideo) {
      return await handleGenerateVideo();
    }
    return await handleGenerateImage();
  };

  // Same fire-and-forget wrapper for inpaint so callers (FloatingActionBar
  // handleSubmit, the inpaint button's onClick) don't have to `void` it
  // themselves and don't trip biome's no-floating-promises rule.
  const handleInpaint = () => {
    void handleInpaintAsync();
  };

  const handleInpaintAsync = async () => {
    if (!prompt.trim() || !inpaintTarget || isInpainting) return;

    const currentPrompt = prompt.trim();

    // Phase 1: synchronous setup. Any throw here (exportMask is user code on
    // window, createInpaintPlaceholder touches tldraw internals) becomes a
    // toast and bails — no placeholder is created, no task is registered,
    // so there's nothing to roll back.
    let taskId: string;
    let shapeId: string;
    let currentImageData: string;
    let maskData: string;
    try {
      const exportMask = (window as unknown as { __exportInpaintMask?: () => string })
        .__exportInpaintMask;
      if (!exportMask) return;

      maskData = exportMask();
      if (!maskData) {
        alert(t("actionBar.missingMask"));
        return;
      }

      currentImageData = inpaintTarget.imageData;
      const originalShapeId = inpaintTarget.shapeId;
      const originalShape = editor.getShape(originalShapeId as TLShapeId);
      const origProps = originalShape?.props as { w: number; h: number } | undefined;
      const origW = origProps?.w || DEFAULT_MAX_IMAGE_SIZE;
      const origH = origProps?.h || DEFAULT_MAX_IMAGE_SIZE;

      taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      shapeId = createInpaintPlaceholder(editor, {
        prompt: currentPrompt,
        width: origW,
        height: origH,
        x: (originalShape?.x || 0) + origW + 20,
        y: originalShape?.y || 0,
      });

      startGenerating(taskId, shapeId, currentPrompt, {
        modelId: currentModel.id,
        modelName: currentModel.name,
        aspectRatio,
        imageSize,
      });
      setPrompt("");
      exitInpaintMode();

      // Clear selection so floating bars disappear after generation starts
      editor.selectNone();
    } catch (err) {
      console.error("Failed to set up inpaint:", err);
      toast.dismiss();
      toast.error(err instanceof Error ? err.message : t("actionBar.inpaintFailed"), {
        duration: Number.POSITIVE_INFINITY,
      });
      return;
    }

    // Phase 2: the actual async inpaint call. Failure here rolls back the
    // placeholder and task that Phase 1 created.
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

  return {
    handleGenerate,
    handleInpaint,
    isVideo,
    isInpainting,
    editMode,
  };
}
