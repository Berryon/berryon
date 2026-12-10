import type { TFunction } from "i18next";
import { toast } from "sonner";
import type { Editor, TLImageShape, TLVideoShape } from "tldraw";
import { useSession } from "@/lib/auth-client";
import { useCostLabel } from "@/lib/billing-display";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { promptFirstPurchase } from "@/lib/first-purchase";
import type { ImageMeta } from "@/lib/image-assets";
import { createPlaceholderShape } from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import {
  buildUpscaleOptionSections,
  buildUpscaleSubmissionSpec,
  type UpscaleChoice,
  type UpscaleDropdownSection,
} from "./use-toolbar-upscale-utils";

export type { UpscaleChoice, UpscaleDropdownSection } from "./use-toolbar-upscale-utils";

type ToolbarShape = TLImageShape | TLVideoShape;

interface UseToolbarUpscaleParams {
  editor: Editor;
  t: TFunction<"canvas">;
  getSelectedShape: () => ToolbarShape | null;
  getSelectedAssetUrl: () => string | null;
  getSelectedImageMeta: () => ImageMeta | null;
  selectedImageId: string | null;
}

interface UseToolbarUpscaleResult {
  handleUpscale: (choice: UpscaleChoice) => Promise<void>;
  getUpscaleSections: () => UpscaleDropdownSection[];
  isUpscaling: boolean;
}

/**
 * Submits a Nano Banana 3 Studio HD or SeedVR Fast upscale task to the generation queue
 * and drops a placeholder shape bound to the task.
 */
export function useToolbarUpscale({
  editor,
  t,
  getSelectedShape,
  getSelectedAssetUrl,
  getSelectedImageMeta,
  selectedImageId,
}: UseToolbarUpscaleParams): UseToolbarUpscaleResult {
  const { data: session } = useSession();
  const projectId = useAIStore((s) => s.projectId);
  const submitUpscaleTask = useGenerationTaskStore((s) => s.submitUpscaleTask);
  const bindTask = useGenerationTaskStore((s) => s.bindTask);
  const costLabel = useCostLabel();

  const getUpscaleSections = (): UpscaleDropdownSection[] => {
    const sourceMeta = getSelectedImageMeta();
    const sourceShape = getSelectedShape();
    let dims: { width: number; height: number } | null = null;
    if (sourceMeta?.originalWidth && sourceMeta?.originalHeight) {
      dims = { width: sourceMeta.originalWidth, height: sourceMeta.originalHeight };
    } else if (sourceShape && sourceShape.type === "image") {
      const asset = sourceShape.props.assetId ? editor.getAsset(sourceShape.props.assetId) : null;
      if (asset?.type === "image" && asset.props.w && asset.props.h) {
        dims = { width: asset.props.w, height: asset.props.h };
      } else {
        dims = { width: sourceShape.props.w, height: sourceShape.props.h };
      }
    }
    return buildUpscaleOptionSections({
      dims,
      costLabel,
      t: (key, opts) => String(t(key as never, opts as never)),
    });
  };

  const handleUpscale = async (choice: UpscaleChoice) => {
    const imageData = getSelectedAssetUrl();
    if (!session || !imageData || !selectedImageId || !projectId) return;

    const meta = getSelectedImageMeta();
    if (meta?.source === "generating" || meta?.source === "decomposing") {
      toast.error(t("floatingToolbar.inpaintUnavailableGenerating"));
      return;
    }
    if (meta?.source === "uploading") {
      toast.error(t("floatingToolbar.inpaintUnavailableUploading"));
      return;
    }

    const shape = getSelectedShape();
    if (shape?.type !== "image") return;

    try {
      if (await promptFirstPurchase(session.user.id)) return;
      if (useAIStore.getState().projectId !== projectId) return;

      const spec = buildUpscaleSubmissionSpec(choice, { projectId, imageData });
      const task = await submitUpscaleTask(spec.request);

      const aspectRatio = `${shape.props.w}:${shape.props.h}`;
      const shapeId = createPlaceholderShape(editor, {
        taskId: task.id,
        outputIndex: 0,
        aspectRatio,
        modelId: spec.placeholder.modelId,
        modelName: spec.placeholder.modelName,
        prompt: spec.placeholder.prompt,
        imageSize: spec.placeholder.imageSize,
        mediaType: "image",
        source: "generating",
        position: placePlaceholderNextToShape(editor, shape.id, aspectRatio),
      });

      bindTask(task, shapeId);
      requestCanvasSave();
      editor.selectNone();
    } catch (error) {
      const message = error instanceof Error ? error.message : t("floatingToolbar.upscaleFailed");
      toast.error(message);
    }
  };

  return { handleUpscale, getUpscaleSections, isUpscaling: false };
}
