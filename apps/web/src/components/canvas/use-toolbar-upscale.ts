import { NANO_BANANA_3_UPSCALE_8K_MIN_PIXELS } from "@repo/shared";
import type { TFunction } from "i18next";
import { toast } from "sonner";
import type { Editor, TLImageShape, TLVideoShape } from "tldraw";
import { useSession } from "@/lib/auth-client";
import { useBillingEnabled, useCostLabel } from "@/lib/billing-display";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { promptFirstPurchase } from "@/lib/first-purchase";
import type { ImageMeta } from "@/lib/image-assets";
import { createPlaceholderShape } from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { resolveShapeNaturalDimensions } from "./studio-mask-utils";
import {
  buildUpscaleOptionSections,
  buildUpscaleSubmissionSpec,
  type UpscaleChoice,
  type UpscaleDropdownSection,
  type UpscaleLocaleKey,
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
  handleUpscale: (choice: UpscaleChoice, approvedMicroUsd?: number) => Promise<void>;
  getUpscaleSections: () => UpscaleDropdownSection[];
  isUpscaling: boolean;
}

function getSelectedImageDimensions(
  editor: Editor,
  shape: ToolbarShape | null,
  meta: ImageMeta | null,
): { width: number; height: number } | null {
  if (meta?.originalWidth && meta?.originalHeight) {
    return { width: meta.originalWidth, height: meta.originalHeight };
  }
  if (shape?.type === "image") {
    return resolveShapeNaturalDimensions(editor, shape);
  }
  return null;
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
  const billingEnabled = useBillingEnabled();

  const translateUpscale = (key: UpscaleLocaleKey, opts?: Record<string, unknown>): string =>
    t(key, opts);

  const getUpscaleSections = (): UpscaleDropdownSection[] => {
    const dims = getSelectedImageDimensions(editor, getSelectedShape(), getSelectedImageMeta());
    return buildUpscaleOptionSections({
      dims,
      costLabel: billingEnabled ? costLabel : undefined,
      t: translateUpscale,
    });
  };

  const handleUpscale = async (choice: UpscaleChoice, approvedMicroUsd?: number) => {
    if (billingEnabled && approvedMicroUsd === undefined) return;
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

    const dims = getSelectedImageDimensions(editor, shape, meta);
    if (
      choice === "nb3-8K" &&
      dims &&
      dims.width * dims.height <= NANO_BANANA_3_UPSCALE_8K_MIN_PIXELS
    ) {
      toast.error(t("floatingToolbar.upscaleNb38kMinPixels"));
      return;
    }

    try {
      if (await promptFirstPurchase(session.user.id)) return;
      if (useAIStore.getState().projectId !== projectId || !editor.getShape(shape.id)) return;

      const spec = buildUpscaleSubmissionSpec(choice, { projectId, imageData });
      const task = await submitUpscaleTask(spec.request, approvedMicroUsd);
      if (useAIStore.getState().projectId !== projectId || !editor.getShape(shape.id)) return;

      const naturalDims = dims ?? resolveShapeNaturalDimensions(editor, shape);
      const aspectRatio = `${naturalDims.width}:${naturalDims.height}`;
      const modelName = choice.startsWith("nb3-")
        ? t("floatingToolbar.upscaleNb3Tier", { tier: spec.placeholder.imageSize })
        : t(choice === "seedvr-x4" ? "floatingToolbar.upscale4x" : "floatingToolbar.upscale2x");
      const shapeId = createPlaceholderShape(editor, {
        taskId: task.id,
        outputIndex: 0,
        aspectRatio,
        modelId: spec.placeholder.modelId,
        modelName,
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
