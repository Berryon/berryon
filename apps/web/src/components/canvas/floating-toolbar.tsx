import { requestCanvasSave } from "@/lib/canvas-events";
import { downloadFileWithFallback } from "@/lib/download-utils";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import {
  DEFAULT_MAX_IMAGE_SIZE,
  type ImageMeta,
  getImageDimensions,
  removePlaceholderShape,
} from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import {
  CopyIcon,
  CornersOutIcon,
  DownloadIcon,
  PaintBrushIcon,
  PenIcon,
  SelectionForegroundIcon,
  SpinnerGapIcon,
} from "@phosphor-icons/react";
import { quoteFixedOperationCredits } from "@repo/shared";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AssetRecordType,
  type TLImageShape,
  type TLShapeId,
  type TLVideoShape,
  createShapeId,
  useEditor,
} from "tldraw";
import { MultiSelectToolbar } from "./multi-select-toolbar";
import { ToolbarDropdownButton } from "./toolbar-dropdown-button";
import { useToolbarUpscale } from "./use-toolbar-upscale";

// Shape types that show the floating toolbar
type ToolbarShape = TLImageShape | TLVideoShape;

export function FloatingToolbar() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { editMode, enterInpaintMode, removeBackground, isRemovingBackground } = useAIStore();
  const infoShapeId = useAIStore((s) => s.infoShapeId);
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
    editor.createShape({
      id: newShapeId,
      type: shape.type,
      x: shape.x + shape.props.w + 20,
      y: shape.y,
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
    if (meta?.source === "generating") {
      alert(t("floatingToolbar.inpaintUnavailableGenerating"));
      return;
    }
    if (meta?.source === "uploading") {
      alert(t("floatingToolbar.inpaintUnavailableUploading"));
      return;
    }
    enterInpaintMode(selectedImageId, imageData);
  };

  // Handle remove-background click
  const handleRemoveBackground = async () => {
    const imageData = getSelectedAssetUrl();
    if (!imageData || !selectedImageId) return;

    const meta = getSelectedImageMeta();
    if (meta?.source === "generating") {
      alert(t("floatingToolbar.removeBackgroundUnavailableGenerating"));
      return;
    }
    if (meta?.source === "uploading") {
      alert(t("floatingToolbar.removeBackgroundUnavailableUploading"));
      return;
    }

    const shape = getSelectedShape();
    if (!shape || shape.type !== "image") return;

    // Create placeholder to the right of the source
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
        modelName: "Remove Background",
      }),
    });
    editor.select(placeholderId);

    try {
      const { imageUrl } = await removeBackground(imageData);

      const dimensions = await getImageDimensions(imageUrl);
      let displayW = dimensions.width;
      let displayH = dimensions.height;
      const maxEdge = Math.max(displayW, displayH);
      if (maxEdge > DEFAULT_MAX_IMAGE_SIZE) {
        const scale = DEFAULT_MAX_IMAGE_SIZE / maxEdge;
        displayW = Math.round(displayW * scale);
        displayH = Math.round(displayH * scale);
      }

      const newAssetId = AssetRecordType.createId();
      editor.createAssets([
        {
          id: newAssetId,
          type: "image",
          typeName: "asset",
          props: {
            name: "background-removed.png",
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
          modelId: "bria-rmbg-2.0",
          modelName: "Remove Background",
          generatedAt: Date.now(),
          originalWidth: dimensions.width,
          originalHeight: dimensions.height,
        }),
      });
      editor.select(placeholderId);
      requestCanvasSave();
    } catch (error) {
      removePlaceholderShape(editor, placeholderId);
      const message =
        error instanceof Error ? error.message : t("floatingToolbar.removeBackgroundFailed");
      alert(message);
    }
  };

  // Rename shape
  const handleRename = useCallback(() => {
    if (!selectedImageId) return;
    const shape = editor.getShape(selectedImageId as TLShapeId);
    if (!shape) return;
    const currentName = (shape.meta as Record<string, string>)?.name || "";
    const newName = window.prompt(t("floatingToolbar.renamePrompt"), currentName);
    if (newName !== null) {
      editor.updateShape({
        id: shape.id,
        type: shape.type,
        meta: sanitizeSerializableMeta({ ...shape.meta, name: newName }),
      });
    }
  }, [editor, selectedImageId, t]);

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

  // Hide toolbar when no media selected, no position, during drag, or in edit mode
  if (selectedMediaShapes.length === 0 || !toolbarPosition || isDragging || editMode !== "normal") {
    return null;
  }
  // Hide when user has opened the info view-mode panel — it owns the screen.
  if (infoShapeId) {
    return null;
  }

  // For single selection, check if it's a placeholder
  const meta = currentMeta;
  const isPlaceholder = meta?.source === "draft" || meta?.source === "generating";

  // For multi-selection, check if all are placeholders
  const allPlaceholders =
    isMultiSelect &&
    selectedMediaShapes.every((s) => {
      const m = s.meta as ImageMeta;
      return m?.source === "draft" || m?.source === "generating";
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
      className="pointer-events-auto fixed z-50 flex items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-popover/75 px-2 py-2 backdrop-blur-md"
      style={{
        left: toolbarPosition.x,
        top: toolbarPosition.y,
        transform: "translateX(-50%)",
      }}
    >
      {/* Rename */}
      <button
        type="button"
        onClick={handleRename}
        className={toolbarSecondaryButtonClassName}
        title={t("floatingToolbar.renameTitle")}
      >
        <PenIcon className="h-4 w-4" />
        <span>{t("floatingToolbar.rename")}</span>
      </button>

      {/* CopyIcon */}
      <button
        type="button"
        onClick={handleCopy}
        className={toolbarSecondaryButtonClassName}
        title={isVideo ? t("floatingToolbar.duplicateVideo") : t("floatingToolbar.duplicateImage")}
      >
        <CopyIcon className="h-4 w-4" />
        <span>{t("floatingToolbar.duplicate")}</span>
      </button>

      {/* DownloadIcon */}
      <button
        type="button"
        onClick={handleDownload}
        className={toolbarSecondaryButtonClassName}
        title={isVideo ? t("floatingToolbar.downloadVideo") : t("floatingToolbar.downloadImage")}
      >
        <DownloadIcon className="h-4 w-4" />
        <span>{t("floatingToolbar.download")}</span>
      </button>

      {/* Inpaint + Upscale - hidden for video shapes */}
      {!isVideo && (
        <>
          {/* Divider */}
          <div className="h-5 w-px bg-border/80" />

          <button
            type="button"
            onClick={handleInpaint}
            disabled={isUploading}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors ${
              isUploading
                ? "cursor-not-allowed text-muted-foreground"
                : "bg-transparent text-foreground hover:bg-accent/80 hover:text-foreground"
            }`}
            title={
              isUploading
                ? t("floatingToolbar.inpaintUnavailableUploading")
                : t("floatingToolbar.inpaint")
            }
          >
            <PaintBrushIcon className="h-4 w-4" />
            <span>{t("floatingToolbar.inpaint")}</span>
          </button>

          <button
            type="button"
            onClick={handleRemoveBackground}
            disabled={isUploading || isRemovingBackground}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors ${
              isUploading || isRemovingBackground
                ? "cursor-not-allowed text-muted-foreground"
                : "bg-transparent text-foreground hover:bg-accent/80 hover:text-foreground"
            }`}
            title={`${t("floatingToolbar.removeBackgroundTitle")} · ${t(
              "floatingToolbar.removeBackgroundCost",
              {
                count: quoteFixedOperationCredits("background-remove").finalCredits,
              },
            )}`}
          >
            {isRemovingBackground ? (
              <SpinnerGapIcon className="h-4 w-4 animate-spin" />
            ) : (
              <SelectionForegroundIcon className="h-4 w-4" />
            )}
            <span>{t("floatingToolbar.removeBackground")}</span>
          </button>

          {/* Upscale */}
          <ToolbarDropdownButton
            icon={<CornersOutIcon className="h-4 w-4" />}
            label={t("floatingToolbar.upscale")}
            options={getUpscaleOptions()}
            onSelect={handleUpscale}
            disabled={isUploading}
            loading={isUpscaling}
            loadingIcon={<SpinnerGapIcon className="h-4 w-4 animate-spin" />}
            loadingLabel={t("floatingToolbar.upscaling")}
            buttonClassName={toolbarPrimaryButtonClassName}
            title={
              isUpscaling
                ? t("floatingToolbar.upscaling")
                : isUploading
                  ? t("floatingToolbar.inpaintUnavailableUploading")
                  : t("floatingToolbar.selectUpscale")
            }
          />
        </>
      )}
    </div>
  );
}
