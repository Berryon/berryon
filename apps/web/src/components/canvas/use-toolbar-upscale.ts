import { quoteUpscaleMicroUsd } from "@repo/shared";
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
import type { DropdownOption } from "./toolbar-dropdown-button";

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
  handleUpscale: (factor: "x2" | "x4") => Promise<void>;
  getUpscaleOptions: () => DropdownOption<"x2" | "x4">[];
  isUpscaling: boolean;
}

/**
 * Submits an upscale task to the generation queue and drops a placeholder
 * shape bound to the task. The generation-task polling loop updates the
 * placeholder when the worker finishes.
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

  // Build upscale dropdown options with estimated output resolution and 17MP validation
  const getUpscaleOptions = (): DropdownOption<"x2" | "x4">[] => {
    const MAX_OUTPUT_MEGAPIXELS = 17;
    const sourceMeta = getSelectedImageMeta();
    const sourceShape = getSelectedShape();
    let dims: { width: number; height: number } | null = null;
    if (sourceMeta?.originalWidth && sourceMeta?.originalHeight) {
      dims = { width: sourceMeta.originalWidth, height: sourceMeta.originalHeight };
    } else if (sourceShape && sourceShape.type === "image") {
      dims = { width: sourceShape.props.w, height: sourceShape.props.h };
    }
    const factors: Array<{ value: "x2" | "x4"; multiplier: number; label: string }> = [
      { value: "x2", multiplier: 2, label: t("floatingToolbar.upscale2x") },
      { value: "x4", multiplier: 4, label: t("floatingToolbar.upscale4x") },
    ];

    return factors.map(({ value, multiplier, label }) => {
      if (!dims) {
        return { value, label };
      }
      const outW = dims.width * multiplier;
      const outH = dims.height * multiplier;
      const outMP = (outW * outH) / 1_000_000;
      const exceedsLimit = outMP > MAX_OUTPUT_MEGAPIXELS;
      const microUsd = quoteUpscaleMicroUsd({
        inputWidth: dims.width,
        inputHeight: dims.height,
        factor: value,
      }).microUsd;

      return {
        value,
        label,
        sublabel: costLabel(microUsd),
        description: t("floatingToolbar.upscaleDescription", {
          width: dims.width,
          height: dims.height,
          outWidth: outW,
          outHeight: outH,
        }),
        disabled: exceedsLimit,
        disabledReason: exceedsLimit
          ? t("floatingToolbar.upscaleDisabledReason", {
              megapixels: outMP.toFixed(1),
              limit: MAX_OUTPUT_MEGAPIXELS,
            })
          : undefined,
      };
    });
  };

  const handleUpscale = async (factor: "x2" | "x4") => {
    const imageData = getSelectedAssetUrl();
    if (!session || !imageData || !selectedImageId || !projectId) return;

    const meta = getSelectedImageMeta();
    if (meta?.source === "generating") {
      toast.error(t("floatingToolbar.inpaintUnavailableGenerating"));
      return;
    }
    if (meta?.source === "uploading") {
      toast.error(t("floatingToolbar.inpaintUnavailableUploading"));
      return;
    }

    const shape = getSelectedShape();
    if (!shape || shape.type !== "image") return;

    try {
      if (await promptFirstPurchase(session.user.id)) return;
      if (useAIStore.getState().projectId !== projectId) return;
      const task = await submitUpscaleTask({
        projectId,
        imageData,
        upscaleFactor: factor,
      });

      // Drop a placeholder bound to the task — the polling loop will replace
      // it when finalization produces the upscaled image.
      const aspectRatio = `${shape.props.w}:${shape.props.h}`;
      const shapeId = createPlaceholderShape(editor, {
        taskId: task.id,
        outputIndex: 0,
        // Preserve the source image's aspect ratio for the placeholder.
        aspectRatio,
        modelId: "fal-ai/seedvr/upscale/image",
        modelName: `SeedVR2 Upscale (${factor})`,
        prompt: `Upscale ${factor}`,
        imageSize: "1K",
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

  // isUpscaling is no longer a global flag — it's per-task now. Keep it false
  // so the existing UI contract (spinner on the dropdown button) continues to
  // compile; individual task status lives in useGenerationTaskStore.
  return { handleUpscale, getUpscaleOptions, isUpscaling: false };
}
