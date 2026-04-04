import { requestCanvasSave } from "@/lib/canvas-events";
import { writeGenerationBinding } from "@/lib/generation-binding";
import {
  createPlaceholderShape,
  getPlaceholderDimensions,
  removePlaceholderShape,
} from "@/lib/image-assets";
import { enhancePrompt } from "@/lib/prompt-builder";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor } from "tldraw";

/**
 * Consumes `currentPrompt` from the AI store on mount and triggers
 * a single image generation. Used when navigating from the home page
 * "Create" button so the prompt carries over to the canvas.
 */
export function AutoGenerateOnMount() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const consumed = useRef(false);

  const {
    currentPrompt,
    setCurrentPrompt,
    currentModel,
    aspectRatio,
    imageSize,
    projectId,
    startGenerating,
    failGenerating,
  } = useAIStore();

  const bindTask = useGenerationTaskStore((s) => s.bindTask);
  const submitImageTask = useGenerationTaskStore((s) => s.submitImageTask);

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally consumes the carried-over prompt once on mount
  useEffect(() => {
    if (consumed.current || !currentPrompt.trim() || !projectId) return;
    consumed.current = true;

    const prompt = currentPrompt.trim();
    // Clear the store prompt so it doesn't fire again
    setCurrentPrompt("");

    const run = async () => {
      const pendingTaskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const { width, height } = getPlaceholderDimensions(aspectRatio);

      // Place in center of viewport
      const viewportCenter = editor.getViewportScreenCenter();
      const pageCenter = editor.screenToPage(viewportCenter);

      const shapeId = createPlaceholderShape(editor, {
        taskId: pendingTaskId,
        aspectRatio,
        modelId: currentModel.id,
        modelName: currentModel.name,
        prompt,
        imageSize,
        mediaType: "image",
        source: "generating",
        name: t("actionBar.imageCardName"),
        position: {
          x: pageCenter.x - width / 2,
          y: pageCenter.y - height / 2,
          anchorLeft: true,
        },
      });

      startGenerating(pendingTaskId, shapeId, prompt);

      try {
        const task = await submitImageTask({
          projectId,
          prompt: enhancePrompt(prompt),
          model: currentModel.id,
          aspectRatio,
          imageSize,
          numberOfImages: 1,
        });

        bindTask(task, shapeId);
        const shape = editor.getShape(shapeId as TLShapeId);
        if (shape?.type === "image") {
          editor.updateShape({
            id: shapeId as TLShapeId,
            type: "image",
            meta: writeGenerationBinding(
              {
                ...(shape.meta as Record<string, unknown> | undefined),
                taskId: task.id,
              },
              {
                version: 1,
                taskId: task.id,
                outputIndex: 0,
                status: "pending",
                mediaType: "image",
              },
            ),
          });
        }
        requestCanvasSave();
      } catch (err) {
        removePlaceholderShape(editor, shapeId);
        failGenerating(pendingTaskId);
        toast.error(err instanceof Error ? err.message : t("actionBar.generateFailed"));
      }
    };

    run();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- intentionally runs once on mount

  return null;
}
