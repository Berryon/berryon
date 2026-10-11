import { SelectionForegroundIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import { quoteFixedOperationCredits } from "@repo/shared";
import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { Editor, TLImageShape, TLShapeId, TLVideoShape } from "tldraw";
import { useSession } from "@/lib/auth-client";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { writeGenerationBinding } from "@/lib/generation-binding";
import { createPlaceholderShape, type ImageMeta, removePlaceholderShape } from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";

type ToolbarShape = TLImageShape | TLVideoShape;

interface UseToolbarRemoveBackgroundParams {
  editor: Editor;
  t: TFunction<"canvas">;
  getSelectedShape: () => ToolbarShape | null;
  getSelectedAssetUrl: () => string | null;
  getSelectedImageMeta: () => ImageMeta | null;
  selectedImageId: string | null;
}

export function useToolbarRemoveBackground({
  editor,
  t,
  getSelectedShape,
  getSelectedAssetUrl,
  getSelectedImageMeta,
  selectedImageId,
}: UseToolbarRemoveBackgroundParams) {
  const { data: session } = useSession();
  const projectId = useAIStore((state) => state.projectId);
  const submitBgRemoveTask = useGenerationTaskStore((state) => state.submitBgRemoveTask);
  const bindTask = useGenerationTaskStore((state) => state.bindTask);
  const [isRemovingBackground, setIsRemovingBackground] = useState(false);

  const handleRemoveBackground = async () => {
    if (isRemovingBackground) return;
    const imageData = getSelectedAssetUrl();
    if (!session || !imageData || !selectedImageId || !projectId) return;

    const meta = getSelectedImageMeta();
    if (meta?.source === "generating" || meta?.source === "decomposing") {
      toast.error(t("floatingToolbar.removeBackgroundUnavailableGenerating"));
      return;
    }
    if (meta?.source === "uploading") {
      toast.error(t("floatingToolbar.removeBackgroundUnavailableUploading"));
      return;
    }

    const shape = getSelectedShape();
    if (!shape) return;

    setIsRemovingBackground(true);
    let placeholderShapeId: string | null = null;
    try {
      if (await promptFirstPurchase(session.user.id)) return;
      if (useAIStore.getState().projectId !== projectId) return;
      const aspectRatio = `${shape.props.w}:${shape.props.h}`;
      placeholderShapeId = createPlaceholderShape(editor, {
        taskId: `pending-background-remove:${crypto.randomUUID()}`,
        outputIndex: 0,
        aspectRatio,
        modelId: "bria-rmbg-2.0",
        modelName: "Remove Background",
        prompt: "Remove background",
        imageSize: "1K",
        mediaType: "image",
        source: "generating",
        position: placePlaceholderNextToShape(editor, shape.id, aspectRatio),
      });
      requestCanvasSave();

      const task = await submitBgRemoveTask({ projectId, imageData });
      const placeholder = editor.getShape(placeholderShapeId as TLShapeId);
      if (placeholder?.type === "image") {
        editor.updateShape({
          id: placeholder.id,
          type: "image",
          meta: writeGenerationBinding(
            { ...(placeholder.meta as ImageMeta), taskId: task.id },
            {
              version: 1,
              taskId: task.id,
              outputIndex: 0,
              status: "pending",
              mediaType: "image",
            },
          ),
        });
        bindTask(task, placeholderShapeId);
      }
      requestCanvasSave();
      editor.selectNone();
    } catch (error) {
      if (placeholderShapeId) {
        removePlaceholderShape(editor, placeholderShapeId);
        requestCanvasSave();
      }
      const message =
        error instanceof Error ? error.message : t("floatingToolbar.removeBackgroundFailed");
      toast.error(message);
    } finally {
      setIsRemovingBackground(false);
    }
  };

  return { handleRemoveBackground, isRemovingBackground };
}

interface ToolbarRemoveBackgroundButtonProps {
  isRemoving: boolean;
  onRemove: () => void;
  buttonClassName: string;
}

export function ToolbarRemoveBackgroundButton({
  isRemoving,
  onRemove,
  buttonClassName,
}: ToolbarRemoveBackgroundButtonProps) {
  const { t } = useTranslation("canvas");

  return (
    <button
      type="button"
      onClick={onRemove}
      disabled={isRemoving}
      aria-busy={isRemoving}
      className={`${buttonClassName} disabled:cursor-wait disabled:opacity-50`}
      title={`${t("floatingToolbar.removeBackgroundTitle")} · ${t(
        "floatingToolbar.removeBackgroundCost",
        {
          count: quoteFixedOperationCredits("background-remove").finalCredits,
        },
      )}`}
    >
      {isRemoving ? (
        <SpinnerGapIcon className="h-4 w-4 animate-spin" />
      ) : (
        <SelectionForegroundIcon className="h-4 w-4" />
      )}
      <span>{t("floatingToolbar.removeBackground")}</span>
    </button>
  );
}
