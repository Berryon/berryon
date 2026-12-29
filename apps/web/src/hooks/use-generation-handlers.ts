import { type Dispatch, type SetStateAction, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor } from "tldraw";
import {
  type CanvasRemixDraft,
  getCanvasImageRequestContext,
  resolveCanvasManualReferenceUrls,
  shouldRestoreCanvasRemixPrompt,
} from "@/components/canvas/canvas-remix";
import {
  DEFAULT_INPAINT_REMOVAL_PROMPT,
  getSelectedImageIds,
  getSelectedImageUrls,
} from "@/components/canvas/floating-action-bar-utils";
import { resolveReferenceImageUrls } from "@/components/canvas/reference-image-resolver";
import type { RefImage } from "@/components/canvas/reference-image-row";
import type { SelectionState } from "@/hooks/use-selection-state";
import { isApiKeyError } from "@/lib/api-keys";
import { normalizeAspectRatio } from "@/lib/aspect-ratio";
import { useSession } from "@/lib/auth-client";
import { requestCanvasSave } from "@/lib/canvas-events";
import { generateNameFromPrompt } from "@/lib/card-name-utils";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { sanitizeSerializableMeta, writeGenerationBinding } from "@/lib/generation-binding";
import {
  canvasVideoInputs,
  clampCanvasVideoAspectRatio,
  type GenerationParams,
  getGifRequestParams,
  getVideoInputReferenceLimit,
  getVideoRequestResolution,
} from "@/lib/generation-params";
import {
  createInpaintPlaceholder,
  createPlaceholderShape,
  DEFAULT_MAX_IMAGE_SIZE,
  findNonOverlappingPosition,
  getPlaceholderDimensions,
  getVideoPlaceholderDimensions,
  type ImageMeta,
} from "@/lib/image-assets";
import { buildKlingLongImageFields } from "@/lib/kling-long-image-request";
import { klingLongImagePlaceholderSize } from "@/lib/placeholder-layout";
import { resizePlaceholderShape } from "@/lib/placeholder-shape";
import { enhanceInpaintPrompt, enhancePrompt } from "@/lib/prompt-builder";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";

interface UseGenerationHandlersArgs {
  selection: SelectionState;
  prompt: string;
  setPrompt: Dispatch<SetStateAction<string>>;
  manualRefImages: RefImage[];
  orderedRefImages: RefImage[] | undefined;
  generationParams: GenerationParams;
  approvedMicroUsd?: number;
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
  approvedMicroUsd,
  activeMoodboardId,
  remixDraft,
}: UseGenerationHandlersArgs) {
  const editor = useEditor();
  const { data: session, isPending: isSessionPending } = useSession();
  const userId = session?.user.id;
  const { t } = useTranslation("canvas");
  const projectId = useAIStore((s) => s.projectId);
  const editMode = useAIStore((s) => s.editMode);
  const inpaintTarget = useAIStore((s) => s.inpaintTarget);
  const exitInpaintMode = useAIStore((s) => s.exitInpaintMode);
  const inpaintImage = useAIStore((s) => s.inpaintImage);
  const isInpainting = useAIStore((s) => s.isInpainting);
  const bindTask = useGenerationTaskStore((state) => state.bindTask);
  const submitImageTask = useGenerationTaskStore((state) => state.submitImageTask);
  const submitVideoTask = useGenerationTaskStore((state) => state.submitVideoTask);
  const hasShownVideoRefsTruncatedToast = useRef(false);
  const activeRemixDraftRef = useRef(remixDraft);
  const imageGenerationRequestTokenRef = useRef(0);
  const inpaintSubmittingRef = useRef(false);
  const generationSubmittingRef = useRef(false);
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
    background,
    width,
    height,
    midjourneyOptions,
    animatedGif,
    gifFrameCount,
    gifFrameDurationMs,
    longImageSkill,
    longImageLength,
    webpageSingleRole,
  } = generationParams;
  const isVideo = mediaMode === "video";
  const videoModelUnavailable = currentVideoModel.supportedDurations?.length === 0;

  const handleGenerateImage = async (): Promise<boolean> => {
    if (!prompt.trim() || !projectId || !userId) return false;
    const isEditableSvg = Boolean(
      generationParams.editableSvg && currentModel.id === "nano-banana-3",
    );

    const currentPrompt = prompt.trim();
    const requestToken = ++imageGenerationRequestTokenRef.current;
    const currentAspectRatio = aspectRatio;
    const currentNumberOfImages = isEditableSvg ? 1 : numberOfImages;
    const currentQuality = quality;
    const currentWidth = width;
    const currentHeight = height;
    // Custom-dimension geometry follows the requested W/H, while the schema-valid
    // aspect ratio remains the value sent to the backend.
    const geomAspectRatio =
      currentModel.supportsCustomDimensions && currentWidth && currentHeight
        ? normalizeAspectRatio(`${currentWidth}:${currentHeight}`)
        : currentAspectRatio;

    let submitted = false;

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
      const referenceLimit = currentModel.maxReferenceImages;
      if (referenceLimit !== undefined && referenceImages.length > referenceLimit) {
        toast.error(t("actionBar.videoEdit.referenceLimit", { count: referenceLimit }));
        return false;
      }
      const longImageFields = currentModel.longImage
        ? buildKlingLongImageFields({
            prompt: currentPrompt,
            imageSize,
            skill: longImageSkill,
            length: longImageLength,
            singleRole: webpageSingleRole,
            referenceImages,
          })
        : null;
      if (longImageFields && !longImageFields.ok) {
        toast.error(longImageFields.message);
        return false;
      }
      if (await promptFirstPurchase(userId)) return false;
      if (useAIStore.getState().projectId !== projectId) return false;
      setPrompt("");

      const placeholderFrame = currentModel.longImage
        ? klingLongImagePlaceholderSize(longImageSkill, longImageLength)
        : getPlaceholderDimensions(geomAspectRatio);
      const { width: placeholderWidth, height: placeholderHeight } = placeholderFrame;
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

      const task = await submitImageTask(
        {
          projectId: projectId ?? "",
          prompt: enhancePrompt(currentPrompt),
          negativePrompt: requestContext.negativePrompt,
          model: currentModel.id,
          aspectRatio: currentAspectRatio,
          imageSize,
          numberOfImages: currentNumberOfImages,
          referenceImages: longImageFields?.ok
            ? longImageFields.referenceImages
            : referenceImages.length > 0
              ? referenceImages
              : undefined,
          longImage: longImageFields?.ok ? longImageFields.longImage : undefined,
          moodboardId: currentModel.longImage ? undefined : requestContext.moodboardId,
          quality: currentQuality,
          background:
            !isEditableSvg && currentModel.supportsBackground && background && background !== "auto"
              ? background
              : undefined,
          editableSvg: isEditableSvg ? true : undefined,
          width: currentWidth,
          height: currentHeight,
          midjourneyOptions,
          ...(isEditableSvg
            ? {}
            : getGifRequestParams({
                animatedGif,
                frameCount: gifFrameCount,
                frameDurationMs: gifFrameDurationMs,
                hasReferenceImages: referenceImages.length > 0,
                modelSupportsGif: currentModel.supportsGif,
              })),
        },
        approvedMicroUsd,
      );

      submitted = true;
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
          const nextDraftMeta = isEditableSvg
            ? sanitizeSerializableMeta({
                ...draftMeta,
                source: "decomposing",
                taskId: task.id,
                prompt: currentPrompt,
                modelId: currentModel.id,
                modelName: currentModel.name,
                aspectRatio: geomAspectRatio,
                imageSize,
                mediaType: "image",
                name: generateNameFromPrompt(currentPrompt, t("actionBar.imageCardName")),
                decompose: { taskId: task.id },
                generation: undefined,
              })
            : writeGenerationBinding(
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
              );
          editor.updateShape({
            id: draftStillExists.id,
            type: "image",
            meta: nextDraftMeta,
          });
        } else {
          shapeId = createPlaceholderShape(editor, {
            taskId: task.id,
            aspectRatio: geomAspectRatio,
            modelId: currentModel.id,
            modelName: currentModel.longImage
              ? t("modelNames.klingV4LongImage")
              : currentModel.name,
            prompt: currentPrompt,
            imageSize,
            displaySize: currentModel.longImage
              ? klingLongImagePlaceholderSize(longImageSkill, longImageLength)
              : undefined,
            quality: currentQuality,
            requestedWidth: currentWidth,
            requestedHeight: currentHeight,
            midjourneyOptions,
            outputIndex: i,
            mediaType: "image",
            source: isEditableSvg ? "draft" : "generating",
            position,
          });
          if (isEditableSvg) {
            editor.updateShape({
              id: shapeId as TLShapeId,
              type: "image",
              meta: sanitizeSerializableMeta({
                source: "decomposing",
                taskId: task.id,
                prompt: currentPrompt,
                modelId: currentModel.id,
                modelName: currentModel.name,
                aspectRatio: geomAspectRatio,
                imageSize,
                mediaType: "image",
                name: generateNameFromPrompt(currentPrompt, t("actionBar.imageCardName")),
                decompose: { taskId: task.id },
              }),
            });
          }
        }

        if (isEditableSvg) {
          useGenerationTaskStore
            .getState()
            .setDecomposeContext(task.id, { placeholderShapeId: shapeId });
        } else {
          bindTask(task, shapeId);
        }
      }
      requestCanvasSave();

      editor.selectNone();
      return true;
    } catch (err) {
      if (submitted) {
        requestCanvasSave();
        toast.error(t("errors.generationCanvasFailed"));
        return true;
      }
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
      if (isApiKeyError(err)) setPrompt((current) => current || currentPrompt);
      console.error("Failed to generate images:", err);
      toast.dismiss();
      toast.error(err instanceof Error ? err.message : t("actionBar.generateFailed"), {
        duration: Number.POSITIVE_INFINITY,
      });
      return false;
    }
  };

  const handleGenerateVideo = async (): Promise<boolean> => {
    let submitted = false;
    if (!prompt.trim() || !projectId || !userId || videoModelUnavailable) return false;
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
      if (currentVideoModel.maxReferenceImages === 0 && availableReferenceCount > 0) {
        toast.error(t("actionBar.videoModelNoReferences"));
        return false;
      }

      if (
        videoInputMode === "start-end" &&
        selectedReferenceUrls.length + referenceRefs.length < 2
      ) {
        toast.info(t("actionBar.startEndFramesRequired"));
        return false;
      }

      const resolvedReferenceUrls = resolveReferenceImageUrls(referenceRefs);
      const limitedReferenceImages = [...selectedReferenceUrls, ...resolvedReferenceUrls];
      if (await promptFirstPurchase(userId)) return false;
      if (useAIStore.getState().projectId !== projectId) return false;
      setPrompt("");

      const submittedRatio = clampCanvasVideoAspectRatio({
        modelId: currentVideoModel.id,
        videoInputMode: videoInputMode,
        referenceCount: limitedReferenceImages.length,
        aspectRatio: videoAspectRatio,
      });
      const storedRatio =
        currentVideoModel.id === "pixverse-v7" ? submittedRatio : videoAspectRatio;
      const { width: placeholderWidth, height: placeholderHeight } =
        getVideoPlaceholderDimensions(storedRatio);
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

      if (
        availableReferenceCount > limitedReferenceImages.length &&
        videoInputMode !== "start-end" &&
        !hasShownVideoRefsTruncatedToast.current
      ) {
        toast.info(t("actionBar.videoReferenceImagesTruncated", { count: referenceLimit }));
        hasShownVideoRefsTruncatedToast.current = true;
      }

      const requestResolution = getVideoRequestResolution(currentVideoModel, videoResolution);

      const task = await submitVideoTask(
        {
          projectId: projectId ?? "",
          prompt: enhancePrompt(currentPrompt),
          model: currentVideoModel.id,
          aspectRatio: submittedRatio,
          duration: videoDuration,
          ...canvasVideoInputs(videoInputMode, limitedReferenceImages),
          moodboardId: activeMoodboardId || undefined,
          ...(requestResolution ? { resolution: requestResolution } : {}),
        },
        approvedMicroUsd,
      );

      submitted = true;
      const draftStillExists = reusableDraft ? editor.getShape(reusableDraft.id) : null;

      let shapeId: string;
      if (draftStillExists) {
        shapeId = draftStillExists.id;
        resizePlaceholderShape(editor, draftStillExists.id, {
          aspectRatio: storedRatio,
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
              aspectRatio: storedRatio,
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
          aspectRatio: storedRatio,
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
      if (submitted) {
        requestCanvasSave();
        toast.error(t("errors.generationCanvasFailed"));
        return true;
      }
      if (isApiKeyError(err)) setPrompt((current) => current || currentPrompt);
      console.error("Failed to generate video:", err);
      toast.dismiss();
      toast.error(err instanceof Error ? err.message : t("actionBar.generateVideoFailed"), {
        duration: Number.POSITIVE_INFINITY,
      });
      return false;
    }
  };

  const handleGenerate = async (): Promise<boolean> => {
    if (isSessionPending || !userId || generationSubmittingRef.current) return false;
    generationSubmittingRef.current = true;
    try {
      if (isVideo) return await handleGenerateVideo();
      return await handleGenerateImage();
    } finally {
      generationSubmittingRef.current = false;
    }
  };

  const handleInpaint = () => {
    void handleInpaintAsync();
  };

  const handleInpaintAsync = async () => {
    if (isSessionPending || !userId) return;
    if (!inpaintTarget || isInpainting || inpaintSubmittingRef.current) return;
    inpaintSubmittingRef.current = true;

    // 1-click Eraser: a painted mask alone is enough, so an empty prompt means "remove it".
    const currentPrompt = prompt.trim() || DEFAULT_INPAINT_REMOVAL_PROMPT;

    try {
      const exportMask = (window as unknown as { __exportInpaintMask?: () => Promise<Blob | null> })
        .__exportInpaintMask;
      if (!exportMask) return;
      const maskData = await exportMask();
      if (!maskData) {
        toast.error(t("actionBar.missingMask"));
        return;
      }
      if (await promptFirstPurchase(userId)) return;
      if (useAIStore.getState().projectId !== projectId) return;
      const originalShape = editor.getShape(inpaintTarget.shapeId as TLShapeId);
      const props = originalShape?.props as { w: number; h: number } | undefined;
      const width = props?.w || DEFAULT_MAX_IMAGE_SIZE;
      const height = props?.h || DEFAULT_MAX_IMAGE_SIZE;
      const x = (originalShape?.x || 0) + width + 20;
      const y = originalShape?.y || 0;
      const task = await inpaintImage(
        inpaintTarget.imageData,
        maskData,
        enhanceInpaintPrompt(currentPrompt),
        approvedMicroUsd,
      );
      const shapeId = createInpaintPlaceholder(editor, {
        prompt: currentPrompt,
        width,
        height,
        x,
        y,
      });
      const shape = editor.getShape(shapeId as TLShapeId);
      editor.updateShape({
        id: shapeId as TLShapeId,
        type: "image",
        meta: writeGenerationBinding(
          { ...shape?.meta, taskId: task.id, modelId: task.providerModel },
          {
            version: 1,
            taskId: task.id,
            outputIndex: 0,
            status: "pending",
            mediaType: "image",
          },
        ),
      });
      bindTask(task, shapeId);
      requestCanvasSave();
      setPrompt("");
      exitInpaintMode();
      editor.selectNone();
    } catch (err) {
      console.error("Failed to submit inpaint:", err);
      toast.error(err instanceof Error ? err.message : t("actionBar.inpaintFailed"), {
        duration: Number.POSITIVE_INFINITY,
      });
    } finally {
      inpaintSubmittingRef.current = false;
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
