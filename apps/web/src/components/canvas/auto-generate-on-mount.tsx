import { requestCanvasSave } from "@/lib/canvas-events";
import { createPlaceholderShape, getPlaceholderDimensions } from "@/lib/image-assets";
import { enhancePrompt } from "@/lib/prompt-builder";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor } from "tldraw";

/**
 * Consumes `currentPrompt` from the AI store on mount and triggers
 * a single image generation. Used when navigating from the home page
 * "Create" button so the prompt carries over to the canvas.
 */
export function AutoGenerateOnMount() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const consumed = useRef(false);

  const { currentPrompt, setCurrentPrompt, currentModel, aspectRatio, imageSize, projectId } =
    useAIStore();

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
      const { width, height } = getPlaceholderDimensions(aspectRatio);
      const viewportCenter = editor.getViewportScreenCenter();
      const pageCenter = editor.screenToPage(viewportCenter);

      try {
        // Submit first — get real UUID from server
        const task = await submitImageTask({
          projectId,
          prompt: enhancePrompt(prompt),
          model: currentModel.id,
          aspectRatio,
          imageSize,
          numberOfImages: 1,
        });

        // Then create shape with real task ID
        const shapeId = createPlaceholderShape(editor, {
          taskId: task.id,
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

        bindTask(task, shapeId);
        requestCanvasSave();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("actionBar.generateFailed"));
      }
    };

    run();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- intentionally runs once on mount

  return null;
}
