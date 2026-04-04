import {
  getSelectedImageIds,
  getSelectedImageUrls,
} from "@/components/canvas/floating-action-bar-utils";
import type { RefImage } from "@/components/canvas/reference-image-row";
import type { SelectionState } from "@/hooks/use-selection-state";
import { requestCanvasSave } from "@/lib/canvas-events";
import { writeGenerationBinding } from "@/lib/generation-binding";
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
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor } from "tldraw";

interface UseGenerationHandlersArgs {
  selection: SelectionState;
  prompt: string;
  setPrompt: (value: string) => void;
  manualRefImages: RefImage[];
}

export function useGenerationHandlers({
  selection,
  prompt,
  setPrompt,
  manualRefImages,
}: UseGenerationHandlersArgs) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const {
    startGenerating,
    completeGenerating,
    failGenerating,
    currentModel,
    currentVideoModel,
    aspectRatio,
    projectId,
    videoAspectRatio,
    numberOfImages,
    editMode,
    inpaintTarget,
    exitInpaintMode,
    inpaintImage,
    isInpainting,
    mediaMode,
    videoDuration,
    imageSize,
  } = useAIStore();
  const bindTask = useGenerationTaskStore((state) => state.bindTask);
  const submitImageTask = useGenerationTaskStore((state) => state.submitImageTask);
  const submitVideoTask = useGenerationTaskStore((state) => state.submitVideoTask);

  const isVideo = mediaMode === "video";

  const handleGenerateImage = async () => {
    if (!prompt.trim() || !projectId) return;

    const currentPrompt = prompt.trim();
    const currentAspectRatio = aspectRatio;
    const currentNumberOfImages = numberOfImages;

    // Collect reference images: locked (from selection) + manual
    const lockedUrls = getSelectedImageUrls(selection);
    const manualUrls = manualRefImages.map((r) => r.src);
    const referenceImages = [...lockedUrls, ...manualUrls];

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
              outputIndex: i,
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
          meta: writeGenerationBinding(
            {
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
            {
              version: 1,
              taskId: pendingTaskId,
              outputIndex: i,
              status: "pending",
              mediaType: "image",
            },
          ),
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
      for (const [index, { shapeId }] of placeholders.entries()) {
        bindTask(task, shapeId);
        submittedShapeIds.add(shapeId);

        const shape = editor.getShape(shapeId as TLShapeId);
        if (shape?.type === "image") {
          const meta = shape.meta as ImageMeta | undefined;
          editor.updateShape({
            id: shapeId as TLShapeId,
            type: "image",
            meta: writeGenerationBinding(
              { ...meta, taskId: task.id },
              {
                version: 1,
                taskId: task.id,
                outputIndex: index,
                status: "pending",
                mediaType: "image",
              },
            ),
          });
        }
      }
      requestCanvasSave();
    } catch (err) {
      console.error("Failed to generate images:", err);
      for (const { shapeId } of placeholders) {
        if (submittedShapeIds.has(shapeId)) continue;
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
        outputIndex: 0,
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
        meta: writeGenerationBinding(
          {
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
          {
            version: 1,
            taskId: pendingTaskId,
            outputIndex: 0,
            status: "pending",
            mediaType: "video",
          },
        ),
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
          meta: writeGenerationBinding(
            { ...meta, taskId: task.id },
            {
              version: 1,
              taskId: task.id,
              outputIndex: 0,
              status: "pending",
              mediaType: "video",
            },
          ),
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

    const currentImageData = inpaintTarget.imageData;
    const originalShapeId = inpaintTarget.shapeId;
    const originalShape = editor.getShape(originalShapeId as TLShapeId);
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

  const handleKeyPress = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (editMode === "inpaint") handleInpaint();
      else handleGenerate();
    }
  };

  return {
    handleGenerate,
    handleInpaint,
    handleKeyPress,
    isVideo,
    isInpainting,
    editMode,
    mediaMode,
  };
}
