import { useSaveFromCanvas } from "@/hooks/use-assets";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placeNextToShape } from "@/lib/canvas-placement";
import { downloadFileWithFallback } from "@/lib/download-utils";
import { type ImageMeta, createPlaceholderShape } from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import {
  CopyIcon,
  CornersOutIcon,
  CropIcon,
  DownloadIcon,
  FloppyDisk,
  PaintBrushIcon,
  SelectionForegroundIcon,
  SpinnerGapIcon,
  StackSimpleIcon,
} from "@phosphor-icons/react";
import { quoteFixedOperationCredits } from "@repo/shared";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  type TLImageShape,
  type TLShapeId,
  type TLVideoShape,
  createShapeId,
  useEditor,
} from "tldraw";
import { runDecompose } from "./floating-toolbar-handlers";
import { MultiSelectToolbar } from "./multi-select-toolbar";
import { ToolbarDropdownButton } from "./toolbar-dropdown-button";
import { useToolbarUpscale } from "./use-toolbar-upscale";

// Shape types that show the floating toolbar
type ToolbarShape = TLImageShape | TLVideoShape;

interface FloatingToolbarProps {
  onStartCrop?: (shapeId: TLShapeId) => void;
}

export function FloatingToolbar({ onStartCrop }: FloatingToolbarProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { editMode, enterInpaintMode } = useAIStore();
  const infoShapeId = useAIStore((s) => s.infoShapeId);
  const projectId = useAIStore((s) => s.projectId);
  const submitBgRemoveTask = useGenerationTaskStore((s) => s.submitBgRemoveTask);
  const bindTask = useGenerationTaskStore((s) => s.bindTask);
  // Subscribe to the decompose-context map so we re-render when entries are
  // added/removed. Live `isDecomposing` is derived below from this map and
  // the currently selected shape id.
  const decomposeContext = useGenerationTaskStore((s) => s.decomposeContext);
  const saveFromCanvas = useSaveFromCanvas();
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [selectedMediaShapes, setSelectedMediaShapes] = useState<ToolbarShape[]>([]);
  const [toolbarPosition, setToolbarPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Track dragging state using tldraw's pointer state
  useEffect(() => {
    const checkDragging = () => {
      const isDraggingNow = editor.inputs.isDragging;
      setIsDragging(isDraggingNow);
    };
    const interval = setInterval(checkDragging, 50);
    return () => clearInterval(interval);
  }, [editor]);

  // Update selection and position
  const updateSelection = useCallback(() => {
    const selectedShapes = editor.getSelectedShapes();

    // Filter only image and video shapes
    const mediaShapes = selectedShapes.filter(
      (s) => s.type === "image" || s.type === "video",
    ) as ToolbarShape[];

    setSelectedMediaShapes(mediaShapes);

    if (mediaShapes.length === 1) {
      // Single selection: position above the shape
      const shape = mediaShapes[0];
      setSelectedImageId(shape.id);

      const bounds = editor.getShapePageBounds(shape.id);
      if (bounds) {
        const screenPoint = editor.pageToScreen({ x: bounds.x + bounds.w / 2, y: bounds.y });
        setToolbarPosition({
          x: screenPoint.x,
          y: screenPoint.y - 60,
        });
      }
    } else if (mediaShapes.length > 1) {
      // Multi-selection: position above the selection bounds
      setSelectedImageId(null);
      const selectionBounds = editor.getSelectionPageBounds();
      if (selectionBounds) {
        const screenPoint = editor.pageToScreen({
          x: selectionBounds.x + selectionBounds.w / 2,
          y: selectionBounds.y,
        });
        setToolbarPosition({
          x: screenPoint.x,
          y: screenPoint.y - 60,
        });
      }
    } else {
      setSelectedImageId(null);
      setToolbarPosition(null);
    }
  }, [editor]);

  // Listen for selection and camera changes
  useEffect(() => {
    updateSelection();
    const dispose = editor.store.listen(() => updateSelection());
    return () => dispose();
  }, [editor, updateSelection]);

  // Get the selected shape (image or video)
  const getSelectedShape = (): ToolbarShape | null => {
    if (!selectedImageId) return null;
    const shape = editor.getShape(selectedImageId as TLShapeId);
    if (!shape || (shape.type !== "image" && shape.type !== "video")) return null;
    return shape as ToolbarShape;
  };

  // Get the asset src URL from selected shape
  const getSelectedAssetUrl = (): string | null => {
    const shape = getSelectedShape();
    if (!shape) return null;
    const assetId = shape.props.assetId;
    if (!assetId) return null;
    const asset = editor.getAsset(assetId);
    if (!asset) return null;
    return asset.props.src || null;
  };

  // Get meta info from selected shape (image or video)
  const getSelectedImageMeta = (): ImageMeta | null => {
    const shape = getSelectedShape();
    if (!shape) return null;
    return (shape.meta as unknown as ImageMeta) || null;
  };

  // Duplicate shape and place it to the right of the original
  const handleCopy = () => {
    const shape = getSelectedShape();
    if (!shape) return;

    const newShapeId = createShapeId();
    const pos = placeNextToShape(editor, shape.id, {
      width: shape.props.w,
      height: shape.props.h,
    });
    editor.createShape({
      id: newShapeId,
      type: shape.type,
      x: pos.x,
      y: pos.y,
      props: {
        assetId: shape.props.assetId,
        w: shape.props.w,
        h: shape.props.h,
      },
      meta: shape.meta,
    });
    editor.select(newShapeId);
  };

  // Download image or video - triggers actual browser download
  const handleDownload = async () => {
    const shape = getSelectedShape();
    const meta = getSelectedImageMeta();
    const isVid = shape?.type === "video";

    let downloadUrl: string | null = null;
    if (meta?.source === "uploading" && meta.localPreviewUrl) {
      downloadUrl = meta.localPreviewUrl;
    } else if (isVid && meta?.videoUrl) {
      downloadUrl = meta.videoUrl;
    } else {
      downloadUrl = getSelectedAssetUrl();
    }
    if (!downloadUrl) return;

    const defaultName = isVid ? `video-${Date.now()}.mp4` : `image-${Date.now()}.png`;
    const fileName = meta?.originalFileName || meta?.name || defaultName;

    await downloadFileWithFallback(downloadUrl, fileName);
  };

  // Handle inpaint button click
  const handleInpaint = () => {
    const imageData = getSelectedAssetUrl();
    if (!imageData || !selectedImageId) return;

    const meta = getSelectedImageMeta();
    if (meta?.source === "generating" || meta?.source === "decomposing") {
      alert(t("floatingToolbar.inpaintUnavailableGenerating"));
      return;
    }
    if (meta?.source === "uploading") {
      alert(t("floatingToolbar.inpaintUnavailableUploading"));
      return;
    }
    enterInpaintMode(selectedImageId, imageData);
  };

  // Handle remove-background click — submits a task, drops a bound placeholder.
  const handleRemoveBackground = async () => {
    const imageData = getSelectedAssetUrl();
    if (!imageData || !selectedImageId || !projectId) return;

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

    try {
      const task = await submitBgRemoveTask({ projectId, imageData });

      const shapeId = createPlaceholderShape(editor, {
        taskId: task.id,
        outputIndex: 0,
        aspectRatio: `${shape.props.w}:${shape.props.h}`,
        modelId: "bria-rmbg-2.0",
        modelName: "Remove Background",
        prompt: "Remove background",
        imageSize: "1K",
        mediaType: "image",
        source: "generating",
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
      const message =
        error instanceof Error ? error.message : t("floatingToolbar.removeBackgroundFailed");
      toast.error(message);
    }
  };

  // Handle decompose — delegates to shared handler in floating-toolbar-handlers.ts
  const handleDecompose = async () => {
    const shape = getSelectedShape();
    if (!shape || shape.type !== "image") return;
    const assetUrl = getSelectedAssetUrl();
    if (!assetUrl) return;
    if (!projectId) return;
    const meta = getSelectedImageMeta();
    if (meta?.source === "generating" || meta?.source === "decomposing") {
      toast.error(t("floatingToolbar.decomposeUnavailableGenerating"));
      return;
    }
    if (meta?.source === "uploading") {
      toast.error(t("floatingToolbar.decomposeUnavailableUploading"));
      return;
    }

    await runDecompose(
      { editor, t },
      {
        projectId,
        assetUrl,
        shapeId: shape.id,
        shapeW: shape.props.w,
        shapeH: shape.props.h,
      },
    );
  };

  const handleCrop = () => {
    const shape = getSelectedShape();
    if (!shape || shape.type !== "image") return;
    onStartCrop?.(shape.id);
  };

  // Save selected image to asset library
  const handleSaveToAssets = () => {
    const meta = getSelectedImageMeta();
    if (!meta?.imageId) return;
    saveFromCanvas.mutate({ aiImageId: meta.imageId });
  };

  // Upscale dropdown options + async handler + loading state
  const { handleUpscale, getUpscaleOptions, isUpscaling } = useToolbarUpscale({
    editor,
    t,
    getSelectedShape,
    getSelectedAssetUrl,
    getSelectedImageMeta,
    selectedImageId,
  });

  // Check shape state
  const isMultiSelect = selectedMediaShapes.length > 1;
  const currentMeta = getSelectedImageMeta();
  const isUploading = currentMeta?.source === "uploading";
  const isVideo = getSelectedShape()?.type === "video";

  // True when there's an in-flight decompose task whose source shape is the
  // currently-selected one. Multiple decomposes for different shapes can
  // coexist; we only disable the button for the shape that already has one
  // running. Derived from the store rather than a separate flag so the
  // state stays in sync with the canonical task lifecycle.
  const isDecomposing = (() => {
    if (!selectedImageId) return false;
    for (const ctx of decomposeContext.values()) {
      if (ctx.sourceShapeId === selectedImageId) return true;
    }
    return false;
  })();

  // Hide toolbar when no media selected, no position, during drag, or in edit mode
  if (selectedMediaShapes.length === 0 || !toolbarPosition || isDragging || editMode !== "normal") {
    return null;
  }
  // Hide when user has opened the info view-mode panel — it owns the screen.
  if (infoShapeId) {
    return null;
  }
  // Hide the entire toolbar while the shape is uploading — the user should
  // not be able to trigger any action until the R2 src swap completes.
  if (!isMultiSelect && isUploading) {
    return null;
  }

  // For single selection, check if it's a placeholder
  const meta = currentMeta;
  const isPlaceholder =
    meta?.source === "draft" || meta?.source === "generating" || meta?.source === "decomposing";

  // For multi-selection, check if all are placeholders
  const allPlaceholders =
    isMultiSelect &&
    selectedMediaShapes.every((s) => {
      const m = s.meta as ImageMeta;
      return m?.source === "draft" || m?.source === "generating" || m?.source === "decomposing";
    });

  const toolbarSecondaryButtonClassName =
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-transparent px-3.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground";
  const toolbarPrimaryButtonClassName =
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-transparent px-3.5 text-[13px] font-medium text-foreground transition-colors hover:bg-accent/80 hover:text-foreground";

  // pointer-events-auto needed because tldraw's InFrontOfTheCanvas has pointer-events: none
  // Hide for placeholders
  if (isMultiSelect ? allPlaceholders : isPlaceholder) {
    return null;
  }

  // Multi-selection toolbar: simplified with batch operations
  if (isMultiSelect) {
    return (
      <MultiSelectToolbar editor={editor} shapes={selectedMediaShapes} position={toolbarPosition} />
    );
  }

  // Single selection toolbar
  return (
    <div
      className="pointer-events-auto fixed z-50 flex items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-popover/95 px-2 py-2 backdrop-blur-md"
      style={{
        left: toolbarPosition.x,
        top: toolbarPosition.y,
        transform: "translateX(-50%)",
      }}
    >
      <button
        type="button"
        onClick={handleCopy}
        className={toolbarSecondaryButtonClassName}
        title={isVideo ? t("floatingToolbar.duplicateVideo") : t("floatingToolbar.duplicateImage")}
      >
        <CopyIcon className="h-4 w-4" />
        <span>{t("floatingToolbar.duplicate")}</span>
      </button>

      <button
        type="button"
        onClick={handleDownload}
        className={toolbarSecondaryButtonClassName}
        title={isVideo ? t("floatingToolbar.downloadVideo") : t("floatingToolbar.downloadImage")}
      >
        <DownloadIcon className="h-4 w-4" />
        <span>{t("floatingToolbar.download")}</span>
      </button>

      {/* Save to Assets */}
      <button
        type="button"
        onClick={handleSaveToAssets}
        disabled={isUploading || saveFromCanvas.isPending}
        className={toolbarSecondaryButtonClassName}
        title={t("floatingToolbar.saveToAssets")}
      >
        {saveFromCanvas.isPending ? (
          <SpinnerGapIcon className="h-4 w-4 animate-spin" />
        ) : (
          <FloppyDisk className="h-4 w-4" />
        )}
        <span>{t("floatingToolbar.saveToAssets")}</span>
      </button>

      {/* Inpaint + Upscale - hidden for video shapes */}
      {!isVideo && (
        <>
          {/* Divider */}
          <div className="h-5 w-px bg-border/80" />

          <button
            type="button"
            onClick={handleInpaint}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors bg-transparent text-foreground hover:bg-accent/80 hover:text-foreground"
            title={t("floatingToolbar.inpaint")}
          >
            <PaintBrushIcon className="h-4 w-4" />
            <span>{t("floatingToolbar.inpaint")}</span>
          </button>

          <button
            type="button"
            onClick={handleCrop}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors bg-transparent text-foreground hover:bg-accent/80 hover:text-foreground"
            title={t("floatingToolbar.crop")}
          >
            <CropIcon className="h-4 w-4" />
            <span>{t("floatingToolbar.crop")}</span>
          </button>

          {/* Split Layers (Qwen-Image-Layered via Replicate) */}
          <button
            type="button"
            onClick={handleDecompose}
            disabled={isUploading || isDecomposing}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors ${
              isUploading || isDecomposing
                ? "cursor-not-allowed text-muted-foreground"
                : "bg-transparent text-foreground hover:bg-accent/80 hover:text-foreground"
            }`}
            title={
              isDecomposing
                ? t("floatingToolbar.decomposing")
                : isUploading
                  ? t("floatingToolbar.decomposeUnavailableUploading")
                  : t("floatingToolbar.decompose")
            }
          >
            <StackSimpleIcon className="h-4 w-4" />
            <span>{t("floatingToolbar.decompose")}</span>
          </button>

          <button
            type="button"
            onClick={handleRemoveBackground}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors bg-transparent text-foreground hover:bg-accent/80 hover:text-foreground"
            title={`${t("floatingToolbar.removeBackgroundTitle")} · ${t(
              "floatingToolbar.removeBackgroundCost",
              {
                count: quoteFixedOperationCredits("background-remove").finalCredits,
              },
            )}`}
          >
            <SelectionForegroundIcon className="h-4 w-4" />
            <span>{t("floatingToolbar.removeBackground")}</span>
          </button>

          {/* Upscale */}
          <ToolbarDropdownButton
            icon={<CornersOutIcon className="h-4 w-4" />}
            label={t("floatingToolbar.upscale")}
            options={getUpscaleOptions()}
            onSelect={handleUpscale}
            loading={isUpscaling}
            buttonClassName={toolbarPrimaryButtonClassName}
            title={t("floatingToolbar.selectUpscale")}
          />
        </>
      )}
    </div>
  );
}
