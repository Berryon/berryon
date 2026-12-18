import type { TFunction } from "i18next";
import { useState } from "react";
import { toast } from "sonner";
import type { Editor, TLImageShape } from "tldraw";
import { useSession } from "@/lib/auth-client";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { submitExpandTask } from "@/lib/generation-task-submissions";
import { createPlaceholderShape } from "@/lib/image-assets";
import { createImageEditGuard } from "@/lib/image-edit-target";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { EXPAND_MODEL_ID, type ExpandGeometry } from "./image-expand-utils";

interface SubmitImageExpandParams {
  approvedMicroUsd?: number;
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
  const { data: session } = useSession();
  const bindTask = useGenerationTaskStore((s) => s.bindTask);
  const upsertTasks = useGenerationTaskStore((s) => s.upsertTasks);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitExpand = async ({
    approvedMicroUsd,
    projectId,
    imageData,
    shape,
    geometry,
  }: SubmitImageExpandParams) => {
    if (!session || isSubmitting) return false;
    setIsSubmitting(true);

    try {
      const isActive = createImageEditGuard(
        editor,
        shape.id,
        projectId,
        () => useAIStore.getState().projectId,
      );
      if (!isActive() || (await promptFirstPurchase(session.user.id))) return false;
      if (!isActive()) return false;
      const task = await submitExpandTask(
        { projectId, imageData, ...geometry },
        undefined,
        approvedMicroUsd,
      );
      upsertTasks([task]);
      if (!isActive()) return false;
      const aspectRatio = `${geometry.targetWidth}:${geometry.targetHeight}`;
      const shapeId = createPlaceholderShape(editor, {
        taskId: task.id,
        outputIndex: 0,
        aspectRatio,
        modelId: task.providerModel ?? EXPAND_MODEL_ID,
        modelName: t("floatingToolbar.expand"),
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
