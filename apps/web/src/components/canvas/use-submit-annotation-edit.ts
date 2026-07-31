import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { createPlaceholderShape } from "@/lib/image-assets";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { getImageModelConfig } from "@repo/shared";
import { useCallback, useState } from "react";
import type { Editor, TLImageShape } from "tldraw";
import type { AnnotationPromptNode, ImageAnnotation } from "./annotation-edit-types";
import { type AnnotationEditModelId, buildAnnotationEditRequest } from "./annotation-edit-utils";
import { renderAnnotationGuideFile } from "./annotation-guide-renderer";
import { uploadReferenceImageFile } from "./reference-image-upload";

interface SubmitAnnotationEditInput {
  projectId: string;
  modelId: AnnotationEditModelId;
  sourceShape: TLImageShape;
  originalImageUrl: string;
  annotations: readonly ImageAnnotation[];
  promptDoc: AnnotationPromptNode;
}

function getSourceDimensions(editor: Editor, shape: TLImageShape) {
  const asset = shape.props.assetId ? editor.getAsset(shape.props.assetId) : null;
  if (asset?.type === "image" && asset.props.w && asset.props.h) {
    return { width: asset.props.w, height: asset.props.h };
  }
  return { width: shape.props.w, height: shape.props.h };
}

export function useSubmitAnnotationEdit(editor: Editor) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitImageTask = useGenerationTaskStore((state) => state.submitImageTask);
  const bindTask = useGenerationTaskStore((state) => state.bindTask);

  const submitAnnotationEdit = useCallback(
    async (input: SubmitAnnotationEditInput) => {
      if (isSubmitting) return false;
      setIsSubmitting(true);
      try {
        const guideFile = await renderAnnotationGuideFile({
          imageSrc: input.originalImageUrl,
          annotations: input.annotations,
        });
        const uploadedGuide = await uploadReferenceImageFile({
          projectId: input.projectId,
          file: guideFile,
        });
        const source = getSourceDimensions(editor, input.sourceShape);
        const request = buildAnnotationEditRequest({
          projectId: input.projectId,
          modelId: input.modelId,
          originalImageUrl: input.originalImageUrl,
          guideImageUrl: uploadedGuide.r2Url,
          sourceWidth: source.width,
          sourceHeight: source.height,
          doc: input.promptDoc,
          annotations: input.annotations,
        });
        const task = await submitImageTask(request);
        const shapeId = createPlaceholderShape(editor, {
          taskId: task.id,
          outputIndex: 0,
          aspectRatio: request.aspectRatio,
          modelId: request.model,
          modelName: getImageModelConfig(request.model).name,
          prompt: request.prompt,
          imageSize: request.imageSize,
          mediaType: "image",
          source: "generating",
          position: placePlaceholderNextToShape(editor, input.sourceShape.id, request.aspectRatio),
        });
        bindTask(task, shapeId);
        requestCanvasSave();
        editor.selectNone();
        return true;
      } finally {
        setIsSubmitting(false);
      }
    },
    [bindTask, editor, isSubmitting, submitImageTask],
  );

  return { submitAnnotationEdit, isSubmitting };
}
