import {
  type CanvasRemixDraft,
  getCanvasImageRequestContext,
  resolveCanvasManualReferenceUrls,
  shouldRestoreCanvasRemixPrompt,
} from "@/components/canvas/canvas-remix";
import {
  getSelectedImageIds,
  getSelectedImageUrls,
} from "@/components/canvas/floating-action-bar-utils";
import { resolveReferenceImageUrls } from "@/components/canvas/reference-image-resolver";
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
import { type Dispatch, type SetStateAction, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor } from "tldraw";

interface UseGenerationHandlersArgs {
  selection: SelectionState;
  prompt: string;
  setPrompt: Dispatch<SetStateAction<string>>;
  manualRefImages: RefImage[];
  orderedRefImages: RefImage[] | undefined;
  generationParams: GenerationParams;
  activeMoodboardId?: string | null;
  remixDraft?: CanvasRemixDraft | null;
}

export function useGenerationHandlers({
  selection,
  prompt,
  setPrompt,
  manualRefImages,
  orderedRefImages,
  generationParams,
  activeMoodboardId,
  remixDraft,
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
  const activeRemixDraftRef = useRef(remixDraft);
  const imageGenerationRequestTokenRef = useRef(0);
  activeRemixDraftRef.current = remixDraft;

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
    midjourneyOptions,
  } = generationParams;
  const isVideo = mediaMode === "video";

  const handleGenerateImage = async (): Promise<boolean> => {
    if (!prompt.trim() || !projectId) return false;

    const currentPrompt = prompt.trim();
    const requestToken = ++imageGenerationRequestTokenRef.current;
    const currentAspectRatio = aspectRatio;
    const currentNumberOfImages = numberOfImages;
    const currentQuality = quality;
    const currentWidth = width;
    const currentHeight = height;
    // Custom-dimension geometry follows the requested W/H, while the schema-valid
    // aspect ratio remains the value sent to the backend.
    const geomAspectRatio =
      currentModel.supportsCustomDimensions && currentWidth && currentHeight
        ? normalizeAspectRatio(`${currentWidth}:${currentHeight}`)
        : currentAspectRatio;

    setPrompt("");

    try {
      const orderedUrls =
        orderedRefImages && resolveCanvasManualReferenceUrls(orderedRefImages, remixDraft);
      const requestContext = getCanvasImageRequestContext({
        selection,
        manualReferenceImages: resolveCanvasManualReferenceUrls(manualRefImages, remixDraft),
        orderedReferenceImages: orderedUrls,
        activeMoodboardId,
        remixDraft,
      });
      const referenceImages = requestContext.referenceImages;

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

      const task = await submitImageTask({
        projectId: projectId ?? "",
        prompt: enhancePrompt(currentPrompt),
        negativePrompt: requestContext.negativePrompt,
        model: currentModel.id,
        aspectRatio: currentAspectRatio,
        imageSize,
        numberOfImages: currentNumberOfImages,
        referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
        moodboardId: requestContext.moodboardId,
        quality: currentQuality,
        width: currentWidth,
        height: currentHeight,
        midjourneyOptions,
      });

      for (let i = 0; i < currentNumberOfImages; i++) {
        const position = {
          x: lastPosition.x + i * (placeholderWidth + 20),
          y: lastPosition.y + placeholderHeight / 2,
          anchorLeft: true,
        };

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
                midjourneyOptions,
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
            midjourneyOptions,
            outputIndex: i,
            mediaType: "image",
            source: "generating",
            position,
          });
        }

        bindTask(task, shapeId);
      }
      requestCanvasSave();

      editor.selectNone();
      return true;
    } catch (err) {
      if (remixDraft) {
        setPrompt((current) =>
          shouldRestoreCanvasRemixPrompt({
            submittedDraft: remixDraft,
            activeDraft: activeRemixDraftRef.current,
            currentPrompt: current,
            submittedRequestToken: requestToken,
            activeRequestToken: imageGenerationRequestTokenRef.current,
          })
            ? currentPrompt
            : current,
        );
      }
      console.error("Failed to generate images:", err);
      toast.dismiss();
      toast.error(err instanceof Error ? err.message : t("actionBar.generateFailed"), {
        duration: Number.POSITIVE_INFINITY,
      });
      return false;
    }
  };

  const handleGenerateVideo = async (): Promise<boolean> => {
    if (!prompt.trim() || !projectId) return false;

    const currentPrompt = prompt.trim();

    try {
      const referenceLimit = getVideoInputReferenceLimit(currentVideoModel, videoInputMode);
      const selectedReferenceUrls = orderedRefImages
        ? []
        : getSelectedImageUrls(selection).slice(0, referenceLimit);
      const referenceRefs = orderedRefImages
        ? orderedRefImages.slice(0, referenceLimit)
        : manualRefImages.slice(0, Math.max(0, referenceLimit - selectedReferenceUrls.length));
      const availableReferenceCount = orderedRefImages
        ? orderedRefImages.length
        : getSelectedImageUrls(selection).length + manualRefImages.length;

      if (
        videoInputMode === "start-end" &&
        selectedReferenceUrls.length + referenceRefs.length < 2
      ) {
        toast.info(t("actionBar.startEndFramesRequired"));
        return false;
      }

      const resolvedReferenceUrls = resolveReferenceImageUrls(referenceRefs);
      const limitedReferenceImages = [...selectedReferenceUrls, ...resolvedReferenceUrls];
      setPrompt("");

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
        availableReferenceCount > referenceImages.length &&
        videoInputMode !== "start-end" &&
        !hasShownVideoRefsTruncatedToast.current
      ) {
        toast.info(t("actionBar.videoReferenceImagesTruncated", { count: referenceLimit }));
        hasShownVideoRefsTruncatedToast.current = true;
      }

      const requestResolution = getVideoRequestResolution(currentVideoModel, videoResolution);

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
        moodboardId: activeMoodboardId || undefined,
        ...(requestResolution ? { resolution: requestResolution } : {}),
      });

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

      editor.selectNone();
      return true;
    } catch (err) {
      console.error("Failed to generate video:", err);
      toast.dismiss();
      toast.error(err instanceof Error ? err.message : t("actionBar.generateVideoFailed"), {
        duration: Number.POSITIVE_INFINITY,
      });
      return false;
    }
  };

  const handleGenerate = async (): Promise<boolean> => {
    if (isVideo) {
      return await handleGenerateVideo();
    }
    return await handleGenerateImage();
  };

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
