import { api } from "@/lib/api";
import { requestCanvasSave } from "@/lib/canvas-events";
import { createPlaceholderShape } from "@/lib/image-assets";
import type { ImageMeta } from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { quoteFixedOperationCredits } from "@repo/shared";
import type { TFunction } from "i18next";
import { toast } from "sonner";
import type { Editor, TLImageShape, TLVideoShape } from "tldraw";
import type { DropdownOption } from "./toolbar-dropdown-button";

type ToolbarShape = TLImageShape | TLVideoShape;
type ExpandPreset = "1:1" | "4:3" | "3:4" | "16:9" | "9:16" | "scale-125";

const MAX_EXPAND_PIXELS = 17_000_000;
const EXPAND_MODEL_ID = "fal-ai/nano-banana-2/edit";
const EXPAND_MODEL_NAME = "Nano Banana 2 Edit";

const EXPAND_PRESETS: Array<{ value: ExpandPreset; ratio?: number }> = [
  { value: "1:1", ratio: 1 },
  { value: "4:3", ratio: 4 / 3 },
  { value: "3:4", ratio: 3 / 4 },
  { value: "16:9", ratio: 16 / 9 },
  { value: "9:16", ratio: 9 / 16 },
  { value: "scale-125" },
];

interface UseToolbarExpandParams {
  editor: Editor;
  t: TFunction<"canvas">;
  getSelectedShape: () => ToolbarShape | null;
  getSelectedAssetUrl: () => string | null;
  getSelectedImageMeta: () => ImageMeta | null;
  selectedImageId: string | null;
}

interface SourceDimensions {
  width: number;
  height: number;
}

interface ExpandGeometry {
  sourceWidth: number;
  sourceHeight: number;
  targetWidth: number;
  targetHeight: number;
  offsetX: number;
  offsetY: number;
}

function getSourceDimensions(
  editor: Editor,
  shape: ToolbarShape | null,
  meta: ImageMeta | null,
): SourceDimensions | null {
  if (meta?.originalWidth && meta.originalHeight) {
    return { width: meta.originalWidth, height: meta.originalHeight };
  }
  if (!shape || shape.type !== "image") return null;
  const asset = shape.props.assetId ? editor.getAsset(shape.props.assetId) : null;
  const assetProps = asset?.type === "image" ? asset.props : null;
  return {
    width: assetProps?.w || shape.props.w,
    height: assetProps?.h || shape.props.h,
  };
}

function getTargetDimensions(source: SourceDimensions, preset: ExpandPreset) {
  if (preset === "scale-125") {
    return {
      width: Math.round(source.width * 1.25),
      height: Math.round(source.height * 1.25),
    };
  }

  const ratio = EXPAND_PRESETS.find((item) => item.value === preset)?.ratio ?? 1;
  const sourceRatio = source.width / source.height;
  let width = source.width;
  let height = source.height;

  if (sourceRatio > ratio) {
    height = Math.round(width / ratio);
  } else {
    width = Math.round(height * ratio);
  }

  if (width === source.width && height === source.height) {
    width = Math.round(width * 1.25);
    height = Math.round(height * 1.25);
  }

  return { width, height };
}

function buildGeometry(source: SourceDimensions, preset: ExpandPreset): ExpandGeometry {
  const target = getTargetDimensions(source, preset);
  return {
    sourceWidth: source.width,
    sourceHeight: source.height,
    targetWidth: target.width,
    targetHeight: target.height,
    offsetX: Math.floor((target.width - source.width) / 2),
    offsetY: Math.floor((target.height - source.height) / 2),
  };
}

export function useToolbarExpand({
  editor,
  t,
  getSelectedShape,
  getSelectedAssetUrl,
  getSelectedImageMeta,
  selectedImageId,
}: UseToolbarExpandParams) {
  const projectId = useAIStore((s) => s.projectId);
  const bindTask = useGenerationTaskStore((s) => s.bindTask);
  const upsertTasks = useGenerationTaskStore((s) => s.upsertTasks);

  const getExpandOptions = (): DropdownOption<ExpandPreset>[] => {
    const source = getSourceDimensions(editor, getSelectedShape(), getSelectedImageMeta());
    const credits = quoteFixedOperationCredits("image-expand").finalCredits;

    return EXPAND_PRESETS.map((preset) => {
      const label =
        preset.value === "scale-125" ? t("floatingToolbar.expandFreeform") : preset.value;
      if (!source) {
        return {
          value: preset.value,
          label,
          sublabel: t("floatingToolbar.expandCost", { count: credits }),
        };
      }

      const geometry = buildGeometry(source, preset.value);
      const outputMegapixels = (geometry.targetWidth * geometry.targetHeight) / 1_000_000;
      const disabled = outputMegapixels > MAX_EXPAND_PIXELS / 1_000_000;
      return {
        value: preset.value,
        label,
        sublabel: t("floatingToolbar.expandCost", { count: credits }),
        description: t("floatingToolbar.expandDescription", {
          width: source.width,
          height: source.height,
          outWidth: geometry.targetWidth,
          outHeight: geometry.targetHeight,
        }),
        disabled,
        disabledReason: disabled
          ? t("floatingToolbar.expandDisabledReason", {
              megapixels: outputMegapixels.toFixed(1),
              limit: (MAX_EXPAND_PIXELS / 1_000_000).toFixed(0),
            })
          : undefined,
      };
    });
  };

  const handleExpand = async (preset: ExpandPreset) => {
    const imageData = getSelectedAssetUrl();
    if (!imageData || !selectedImageId || !projectId) return;

    const meta = getSelectedImageMeta();
    if (meta?.source === "generating" || meta?.source === "decomposing") {
      toast.error(t("floatingToolbar.expandUnavailableGenerating"));
      return;
    }
    if (meta?.source === "uploading") {
      toast.error(t("floatingToolbar.expandUnavailableUploading"));
      return;
    }

    const shape = getSelectedShape();
    if (!shape || shape.type !== "image") return;
    const source = getSourceDimensions(editor, shape, meta);
    if (!source) return;
    const geometry = buildGeometry(source, preset);

    try {
      const response = await api.api["ai-images"].expand.$post({
        json: { projectId, imageData, ...geometry },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("floatingToolbar.expandFailed"));
      }

      const task = json.data.task;
      upsertTasks([task]);
      const shapeId = createPlaceholderShape(editor, {
        taskId: task.id,
        outputIndex: 0,
        aspectRatio: `${geometry.targetWidth}:${geometry.targetHeight}`,
        modelId: EXPAND_MODEL_ID,
        modelName: EXPAND_MODEL_NAME,
        prompt: t("floatingToolbar.expand"),
        imageSize: "1K",
        mediaType: "image",
        source: "generating",
        requestedWidth: geometry.targetWidth,
        requestedHeight: geometry.targetHeight,
        position: {
          x: shape.x + shape.props.w + 20,
          y: shape.y + shape.props.h / 2,
          anchorLeft: true,
        },
      });

      bindTask(task, shapeId);
      requestCanvasSave();
      editor.selectNone();
    } catch (error) {
      const message = error instanceof Error ? error.message : t("floatingToolbar.expandFailed");
      toast.error(message);
    }
  };

  return { handleExpand, getExpandOptions };
}
