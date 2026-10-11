import {
  CopyIcon,
  CornersOutIcon,
  CropIcon,
  FloppyDisk,
  FrameCornersIcon,
  SelectionIcon,
  SpinnerGapIcon,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  createShapeId,
  type TLImageShape,
  type TLShapeId,
  type TLVideoShape,
  useEditor,
} from "tldraw";
import { useSaveFromCanvas } from "@/hooks/use-assets";
import { useSession } from "@/lib/auth-client";
import { placeNextToShape } from "@/lib/canvas-placement";
import { promptFirstPurchase } from "@/lib/first-purchase";
import type { ImageMeta } from "@/lib/image-assets";
import { getSelectionTools } from "@/lib/selection-tools";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { DecomposeToolbarAction } from "./decompose-toolbar-action";
import { FloatingToolbarDivider } from "./floating-toolbar-divider";
import { runDecompose } from "./floating-toolbar-handlers";
import { FloatingToolbarRemixButton } from "./floating-toolbar-remix-button";
import { FloatingToolbarVideoEditButton } from "./floating-toolbar-video-edit-button";
import { MediaExportButton } from "./media-export-button";
import { MultiSelectToolbar } from "./multi-select-toolbar";
import { ToolbarDropdownButton } from "./toolbar-dropdown-button";
import type { CanvasRemixStatus } from "./use-canvas-remix-session";
import {
  ToolbarRemoveBackgroundButton,
  useToolbarRemoveBackground,
} from "./use-toolbar-remove-background";
import { useToolbarUpscale } from "./use-toolbar-upscale";

type ToolbarShape = TLImageShape | TLVideoShape;
interface FloatingToolbarProps {
  onStartCrop?: (shapeId: TLShapeId) => void;
  onStartExpand?: (shapeId: TLShapeId) => void;
  remixStatus: CanvasRemixStatus;
  onActivateRemix: () => void;
  onStartAnnotationEdit?: (shapeId: TLShapeId) => void;
  onStartVideoEdit?: (shapeId: TLShapeId) => void;
}

export function FloatingToolbar({
  onStartCrop,
  onStartExpand,
  remixStatus,
  onActivateRemix,
  onStartAnnotationEdit,
  onStartVideoEdit,
}: FloatingToolbarProps) {
  const editor = useEditor();
  const { data: session, isPending: isSessionPending } = useSession();
  const decomposeSubmittingRef = useRef(false);
  const { t } = useTranslation("canvas");
  const { editMode } = useAIStore();
  const infoShapeId = useAIStore((s) => s.infoShapeId);
  const projectId = useAIStore((s) => s.projectId);
  const decomposeContext = useGenerationTaskStore((s) => s.decomposeContext);
  const saveFromCanvas = useSaveFromCanvas();
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [selectedMediaShapes, setSelectedMediaShapes] = useState<ToolbarShape[]>([]);
  const [toolbarPosition, setToolbarPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const checkDragging = () => {
      const isDraggingNow = editor.inputs.isDragging;
      setIsDragging(isDraggingNow);
    };
    const interval = setInterval(checkDragging, 50);
    return () => clearInterval(interval);
  }, [editor]);

  const updateSelection = useCallback(() => {
    const selectedShapes = editor.getSelectedShapes();

    const mediaShapes = selectedShapes.filter(
      (s) => s.type === "image" || s.type === "video",
    ) as ToolbarShape[];

    // Mixed selections use the common object tools, never a toolbar for one image inside them.
    if (getSelectionTools(selectedShapes) !== "media") {
      setSelectedMediaShapes([]);
      setSelectedImageId(null);
      setToolbarPosition(null);
      return;
    }
    setSelectedMediaShapes(mediaShapes);

    if (mediaShapes.length === 1) {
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

  useEffect(() => {
    updateSelection();
    const dispose = editor.store.listen(() => updateSelection());
    return () => dispose();
  }, [editor, updateSelection]);

  const getSelectedShape = (): ToolbarShape | null => {
    if (!selectedImageId) return null;
    const shape = editor.getShape(selectedImageId as TLShapeId);
    if (!shape || (shape.type !== "image" && shape.type !== "video")) return null;
    return shape as ToolbarShape;
  };

  const getSelectedAssetUrl = (): string | null => {
    const shape = getSelectedShape();
    if (!shape) return null;
    const assetId = shape.props.assetId;
    if (!assetId) return null;
    const asset = editor.getAsset(assetId);
    if (!asset) return null;
    return asset.props.src || null;
  };

  const getSelectedImageMeta = (): ImageMeta | null => {
    const shape = getSelectedShape();
    if (!shape) return null;
    return (shape.meta as unknown as ImageMeta) || null;
  };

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

  const getSelectedExportSource = (): { url: string; fileName: string } | null => {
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
    if (!downloadUrl) return null;

    const defaultName = isVid ? `video-${Date.now()}.mp4` : `image-${Date.now()}.png`;
    const fileName = meta?.originalFileName || meta?.name || defaultName;

    return { url: downloadUrl, fileName };
  };

  const handleAnnotationEdit = () => {
    const imageData = getSelectedAssetUrl();
    if (!imageData || !selectedImageId || !projectId) return;

    const meta = getSelectedImageMeta();
    if (meta?.source === "generating" || meta?.source === "decomposing") {
      toast.error(t("floatingToolbar.annotationEditUnavailableGenerating"));
      return;
    }
    if (meta?.source === "uploading") {
      toast.error(t("floatingToolbar.annotationEditUnavailableUploading"));
      return;
    }
    const shape = getSelectedShape();
    if (!shape || shape.type !== "image") return;
    onStartAnnotationEdit?.(shape.id);
  };

  const handleDecompose = async () => {
    if (isSessionPending || !session?.user.id || decomposeSubmittingRef.current) return;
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

    decomposeSubmittingRef.current = true;
    try {
      if (await promptFirstPurchase(session.user.id)) return;
      if (useAIStore.getState().projectId !== projectId) return;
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
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("floatingToolbar.decomposeFailed"));
    } finally {
      decomposeSubmittingRef.current = false;
    }
  };

  const handleCrop = () => {
    const shape = getSelectedShape();
    if (!shape || shape.type !== "image") return;
    onStartCrop?.(shape.id);
  };

  const handleExpand = () => {
    const shape = getSelectedShape();
    const imageData = getSelectedAssetUrl();
    if (!shape || shape.type !== "image" || !imageData || !projectId) return;

    const meta = getSelectedImageMeta();
    if (meta?.source === "generating" || meta?.source === "decomposing") {
      toast.error(t("floatingToolbar.expandUnavailableGenerating"));
      return;
    }
    if (meta?.source === "uploading") {
      toast.error(t("floatingToolbar.expandUnavailableUploading"));
      return;
    }

    onStartExpand?.(shape.id);
  };

  const handleVideoEdit = () => onStartVideoEdit?.(selectedImageId as TLShapeId);
  const handleSaveToAssets = () => {
    const meta = getSelectedImageMeta();
    if (!meta?.imageId) return;
    saveFromCanvas.mutate({ aiImageId: meta.imageId });
  };

  const { handleUpscale, getUpscaleOptions, isUpscaling } = useToolbarUpscale({
    editor,
    t,
    getSelectedShape,
    getSelectedAssetUrl,
    getSelectedImageMeta,
    selectedImageId,
  });
  const { handleRemoveBackground, isRemovingBackground } = useToolbarRemoveBackground({
    editor,
    t,
    getSelectedShape,
    getSelectedAssetUrl,
    getSelectedImageMeta,
    selectedImageId,
  });
  const isMultiSelect = selectedMediaShapes.length > 1;
  const currentMeta = getSelectedImageMeta();
  const isUploading = currentMeta?.source === "uploading";
  const isVideo = getSelectedShape()?.type === "video";

  const isDecomposing = (() => {
    if (!selectedImageId) return false;
    for (const ctx of decomposeContext.values()) {
      if (ctx.sourceShapeId === selectedImageId) return true;
    }
    return false;
  })();

  if (selectedMediaShapes.length === 0 || !toolbarPosition || isDragging || editMode !== "normal") {
    return null;
  }
  if (infoShapeId) {
    return null;
  }
  if (!isMultiSelect && isUploading) {
    return null;
  }

  const meta = currentMeta;
  const isPlaceholder =
    meta?.source === "draft" || meta?.source === "generating" || meta?.source === "decomposing";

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

  if (isMultiSelect ? allPlaceholders : isPlaceholder) {
    return null;
  }

  if (isMultiSelect) {
    return (
      <MultiSelectToolbar editor={editor} shapes={selectedMediaShapes} position={toolbarPosition} />
    );
  }

  return (
    <div
      className="pointer-events-auto fixed z-50 flex items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-popover/95 px-2 py-2 backdrop-blur-md"
      style={{
        left: toolbarPosition.x,
        top: toolbarPosition.y,
        transform: "translateX(-50%)",
      }}
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={handleCopy}
          className={toolbarSecondaryButtonClassName}
          title={
            isVideo ? t("floatingToolbar.duplicateVideo") : t("floatingToolbar.duplicateImage")
          }
        >
          <CopyIcon className="h-4 w-4" />
          <span>{t("floatingToolbar.duplicate")}</span>
        </button>

        <MediaExportButton
          isVideo={isVideo}
          buttonClassName={toolbarSecondaryButtonClassName}
          getSource={getSelectedExportSource}
        />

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
      </div>

      {isVideo ? (
        <>
          <FloatingToolbarDivider />
          <div className="flex items-center gap-1">
            <FloatingToolbarVideoEditButton onActivate={handleVideoEdit} />
          </div>
        </>
      ) : (
        <>
          <FloatingToolbarDivider />

          <div className="flex items-center gap-1">
            <FloatingToolbarRemixButton status={remixStatus} onActivate={onActivateRemix} />

            <button
              type="button"
              onClick={handleAnnotationEdit}
              className={toolbarPrimaryButtonClassName}
              title={t("floatingToolbar.annotationEdit")}
            >
              <SelectionIcon className="h-4 w-4" />
              <span>{t("floatingToolbar.annotationEdit")}</span>
            </button>

            <button
              type="button"
              onClick={handleCrop}
              className={toolbarPrimaryButtonClassName}
              title={t("floatingToolbar.crop")}
            >
              <CropIcon className="h-4 w-4" />
              <span>{t("floatingToolbar.crop")}</span>
            </button>

            <button
              type="button"
              onClick={handleExpand}
              className={toolbarPrimaryButtonClassName}
              title={t("floatingToolbar.selectExpand")}
            >
              <FrameCornersIcon className="h-4 w-4" />
              <span>{t("floatingToolbar.expand")}</span>
            </button>
          </div>

          <FloatingToolbarDivider />

          <div className="flex items-center gap-1">
            <DecomposeToolbarAction
              isDecomposing={isDecomposing}
              isUploading={isUploading}
              onDecompose={handleDecompose}
            />

            <ToolbarRemoveBackgroundButton
              isRemoving={isRemovingBackground}
              onRemove={handleRemoveBackground}
              buttonClassName={toolbarPrimaryButtonClassName}
            />

            <ToolbarDropdownButton
              icon={<CornersOutIcon className="h-4 w-4" />}
              label={t("floatingToolbar.upscale")}
              options={getUpscaleOptions()}
              onSelect={handleUpscale}
              loading={isUpscaling}
              buttonClassName={toolbarPrimaryButtonClassName}
              title={t("floatingToolbar.selectUpscale")}
            />
          </div>
        </>
      )}
    </div>
  );
}
