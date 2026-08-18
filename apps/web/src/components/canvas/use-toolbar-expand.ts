import { api } from "@/lib/api";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { createPlaceholderShape } from "@/lib/image-assets";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import type { TFunction } from "i18next";
import { useState } from "react";
import { toast } from "sonner";
import type { Editor, TLImageShape } from "tldraw";
import { EXPAND_MODEL_ID, type ExpandGeometry, getExpandModelName } from "./image-expand-utils";

interface SubmitImageExpandParams {
  projectId: string;
  imageData: string;
  shape: TLImageShape;
  geometry: ExpandGeometry;
}

interface UseSubmitImageExpandParams {
  editor: Editor;
  t: TFunction<"canvas">;
}

export function useSubmitImageExpand({ editor, t }: UseSubmitImageExpandParams) {
  const bindTask = useGenerationTaskStore((s) => s.bindTask);
  const upsertTasks = useGenerationTaskStore((s) => s.upsertTasks);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitExpand = async ({
    projectId,
    imageData,
    shape,
    geometry,
  }: SubmitImageExpandParams) => {
    if (isSubmitting) return false;
    setIsSubmitting(true);

    try {
      const response = await api.api["ai-images"].expand.$post(
        {
          json: { projectId, imageData, ...geometry },
        },
        { headers: { "Idempotency-Key": crypto.randomUUID() } },
      );
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("floatingToolbar.expandFailed"));
      }

      const task = json.data.task;
      upsertTasks([task]);
      const aspectRatio = `${geometry.targetWidth}:${geometry.targetHeight}`;
      const shapeId = createPlaceholderShape(editor, {
        taskId: task.id,
        outputIndex: 0,
        aspectRatio,
        modelId: task.providerModel ?? EXPAND_MODEL_ID,
        modelName: getExpandModelName(task.providerModel),
        prompt: t("floatingToolbar.expand"),
        imageSize: "1K",
        mediaType: "image",
        source: "generating",
        requestedWidth: geometry.targetWidth,
        requestedHeight: geometry.targetHeight,
        position: placePlaceholderNextToShape(editor, shape.id, aspectRatio),
      });

      bindTask(task, shapeId);
      requestCanvasSave();
      editor.selectNone();
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : t("floatingToolbar.expandFailed");
      toast.error(message);
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return { submitExpand, isSubmitting };
}
