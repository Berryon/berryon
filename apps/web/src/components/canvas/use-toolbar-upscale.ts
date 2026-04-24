import { requestCanvasSave } from "@/lib/canvas-events";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import {
  DEFAULT_MAX_IMAGE_SIZE,
  type ImageMeta,
  getImageDimensions,
  removePlaceholderShape,
} from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { quoteUpscaleCredits } from "@repo/shared";
import type { TFunction } from "i18next";
import {
  AssetRecordType,
  type Editor,
  type TLImageShape,
  type TLVideoShape,
  createShapeId,
} from "tldraw";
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
 * Encapsulates upscale logic for the FloatingToolbar: produces dropdown options
 * (with 17 MP validation) and the async handler that creates a placeholder shape,
 * calls the AI store, and swaps in the upscaled image.
 */
export function useToolbarUpscale({
  editor,
  t,
  getSelectedShape,
  getSelectedAssetUrl,
  getSelectedImageMeta,
  selectedImageId,
}: UseToolbarUpscaleParams): UseToolbarUpscaleResult {
  const { upscaleImage, isUpscaling } = useAIStore();

  // Build upscale dropdown options with estimated output resolution and 17MP validation
  const getUpscaleOptions = (): DropdownOption<"x2" | "x4">[] => {
    const MAX_OUTPUT_MEGAPIXELS = 17;
    // Get real pixel dimensions: prefer meta, fallback to shape props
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
      const credits = quoteUpscaleCredits({
        inputWidth: dims.width,
        inputHeight: dims.height,
        factor: value,
      }).finalCredits;

      return {
        value,
        label,
        sublabel: t("floatingToolbar.upscaleCost", { count: credits }),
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

  // Handle upscale with factor
  const handleUpscale = async (factor: "x2" | "x4") => {
    const imageData = getSelectedAssetUrl();
    if (!imageData || !selectedImageId) return;

    const meta = getSelectedImageMeta();
    if (meta?.source === "generating") {
      alert(t("floatingToolbar.inpaintUnavailableGenerating"));
      return;
    }
    if (meta?.source === "uploading") {
      alert(t("floatingToolbar.inpaintUnavailableUploading"));
      return;
    }

    const shape = getSelectedShape();
    if (!shape) return;

    // Create placeholder immediately to the right of the original shape
    const placeholderAssetId = AssetRecordType.createId();
    editor.createAssets([
      {
        id: placeholderAssetId,
        type: "image",
        typeName: "asset",
        props: {
          name: "placeholder",
          src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          w: 1,
          h: 1,
          mimeType: "image/png",
          isAnimated: false,
        },
        meta: {},
      },
    ]);
    const placeholderId = createShapeId();
    editor.createShape({
      id: placeholderId,
      type: "image",
      x: shape.x + shape.props.w + 20,
      y: shape.y,
      props: { assetId: placeholderAssetId, w: shape.props.w, h: shape.props.h },
      meta: sanitizeSerializableMeta({
        source: "generating",
        modelName: `SeedVR2 Upscale (${factor})`,
      }),
    });
    editor.select(placeholderId);

    try {
      const { imageUrl } = await upscaleImage(imageData, factor);

      const dimensions = await getImageDimensions(imageUrl);
      let displayW = dimensions.width;
      let displayH = dimensions.height;
      const maxEdge = Math.max(displayW, displayH);
      if (maxEdge > DEFAULT_MAX_IMAGE_SIZE) {
        const scale = DEFAULT_MAX_IMAGE_SIZE / maxEdge;
        displayW = Math.round(displayW * scale);
        displayH = Math.round(displayH * scale);
      }

      // Replace placeholder with real upscaled image
      const newAssetId = AssetRecordType.createId();
      editor.createAssets([
        {
          id: newAssetId,
          type: "image",
          typeName: "asset",
          props: {
            name: "upscaled-image.png",
            src: imageUrl,
            w: dimensions.width,
            h: dimensions.height,
            mimeType: "image/png",
            isAnimated: false,
          },
          meta: {},
        },
      ]);

      editor.updateShape({
        id: placeholderId,
        type: "image",
        props: { assetId: newAssetId, w: displayW, h: displayH },
        meta: sanitizeSerializableMeta({
          source: "ai-generated",
          modelId: "fal-ai/seedvr/upscale/image",
          modelName: `SeedVR2 Upscale (${factor})`,
          generatedAt: Date.now(),
          originalWidth: dimensions.width,
          originalHeight: dimensions.height,
        }),
      });
      editor.select(placeholderId);
      requestCanvasSave();
    } catch (error) {
      removePlaceholderShape(editor, placeholderId);
      const message = error instanceof Error ? error.message : t("floatingToolbar.upscaleFailed");
      alert(message);
    }
  };

  return { handleUpscale, getUpscaleOptions, isUpscaling };
}
