import {
  ArrowsOutSimpleIcon,
  CropIcon,
  MapPinIcon,
  PencilSimpleIcon,
  PlayPauseIcon,
  TShirtIcon,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLImageShape, type TLShapeId, type TLVideoShape, useEditor, useValue } from "tldraw";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useSaveFromCanvas } from "@/hooks/use-assets";
import { useSession } from "@/lib/auth-client";
import { duplicateShapesWithOffset } from "@/lib/canvas-duplicate";
import { requestCanvasSave } from "@/lib/canvas-events";
import { promptFirstPurchase } from "@/lib/first-purchase";
import type { ImageMeta } from "@/lib/image-assets";
import { getSelectionTools } from "@/lib/selection-tools";
import { getAgentPanelInset, useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { useCanvasMediaPreview } from "./canvas-media-preview";
import { getCanvasMediaTarget } from "./canvas-media-target";
import { runDecompose } from "./floating-toolbar-handlers";
import { FloatingToolbarMoreMenu } from "./floating-toolbar-more-menu";
import { FloatingToolbarRemixButton } from "./floating-toolbar-remix-button";
import { FloatingToolbarVideoEditButton } from "./floating-toolbar-video-edit-button";
import { getImageToolbarPosition } from "./image-toolbar-position";
import { MediaExportButton } from "./media-export-button";
import { MultiSelectToolbar } from "./multi-select-toolbar";
import type { CanvasRemixStatus } from "./use-canvas-remix-session";
import { useToolbarRemoveBackground } from "./use-toolbar-remove-background";
import { useToolbarUpscale } from "./use-toolbar-upscale";

type ToolbarShape = TLImageShape | TLVideoShape;
interface FloatingToolbarProps {
  isDragging: boolean;
  onStartCrop?: (shapeId: TLShapeId) => void;
  onStartExpand?: (shapeId: TLShapeId) => void;
  remixStatus: CanvasRemixStatus;
  onActivateRemix: () => void;
  onStartAnnotationEdit?: (shapeId: TLShapeId) => void;
  onStartPinMode?: (shapeId: TLShapeId) => void;
  onStartMockup?: (shapeId: TLShapeId) => void;
  onStartCompress?: (shapeId: TLShapeId) => void;
  onStartVideoEdit?: (shapeId: TLShapeId) => void;
}

export function FloatingToolbar(props: FloatingToolbarProps) {
  return <FloatingToolbarActions {...props} />;
}

function FloatingToolbarActions({
  isDragging,
  onStartCrop,
  onStartExpand,
  remixStatus,
  onActivateRemix,
  onStartAnnotationEdit,
  onStartPinMode,
  onStartMockup,
  onStartCompress,
  onStartVideoEdit,
}: FloatingToolbarProps) {
  const editor = useEditor();
  const mediaPreview = useCanvasMediaPreview();
  const { data: session, isPending: isSessionPending } = useSession();
  const decomposeSubmittingRef = useRef(false);
  const { t } = useTranslation("canvas");
  const editMode = useAIStore((s) => s.editMode);
  const chatOpen = useAgentStore((s) => s.isOpen);
  const chatWidth = useAgentStore((s) => s.agentPanelWidth);
  const infoShapeId = useAIStore((s) => s.infoShapeId);
  const projectId = useAIStore((s) => s.projectId);
  const decomposeContext = useGenerationTaskStore((s) => s.decomposeContext);
  const saveFromCanvas = useSaveFromCanvas();
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [selectedMediaShapes, setSelectedMediaShapes] = useState<ToolbarShape[]>([]);
  const [toolbarPosition, setToolbarPosition] = useState<{ x: number; y: number } | null>(null);
  const toolbarObserverRef = useRef<ResizeObserver | null>(null);
  const [toolbarSize, setToolbarSize] = useState({ width: 380, height: 40 });
  const [topBarBottom, setTopBarBottom] = useState(0);
  // Subscribe only to the boolean threshold (< 0.5) so continuous zooming never re-renders the toolbar.
  const isZoomCompact = useValue("media toolbar zoom compact", () => editor.getZoomLevel() < 0.5, [
    editor,
  ]);

  const setToolbarElement = useCallback((element: HTMLDivElement | null) => {
    toolbarObserverRef.current?.disconnect();
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const { width, height } = element.getBoundingClientRect();
      setToolbarSize((current) =>
        current.width === width && current.height === height ? current : { width, height },
      );
    });
    observer.observe(element);
    toolbarObserverRef.current = observer;
  }, []);

  useLayoutEffect(() => {
    const topBar = document.querySelector<HTMLElement>("[data-canvas-top-bar]");
    if (!topBar) return;
    const updateBottom = () => {
      const bounds = topBar.getBoundingClientRect();
      setTopBarBottom(bounds.height > 0 ? bounds.bottom : 0);
    };
    const observer = new ResizeObserver(updateBottom);
    observer.observe(topBar);
    window.addEventListener("resize", updateBottom);
    updateBottom();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateBottom);
    };
  }, []);

  const updateSelection = useCallback(() => {
    const selectedShapes = editor.getSelectedShapes();

    // Fast path: when nothing is selected or selection is not pure media, bail out with
    // referential stability so pointer moves / panning never trigger React re-renders.
    if (selectedShapes.length === 0 || getSelectionTools(selectedShapes) !== "media") {
      setSelectedMediaShapes((prev) => (prev.length === 0 ? prev : []));
      setSelectedImageId((prev) => (prev === null ? prev : null));
      setToolbarPosition((prev) => (prev === null ? prev : null));
      return;
    }

    const mediaShapes = selectedShapes.filter(
      (s) => s.type === "image" || s.type === "video",
    ) as ToolbarShape[];

    setSelectedMediaShapes((prev) => {
      if (prev.length === mediaShapes.length && prev.every((s, i) => s === mediaShapes[i])) {
        return prev;
      }
      return mediaShapes;
    });

    const commitPosition = (next: { x: number; y: number } | null) => {
      setToolbarPosition((prev) => {
        if (prev === next) return prev;
        if (prev && next && prev.x === next.x && prev.y === next.y) return prev;
        return next;
      });
    };

    if (mediaShapes.length === 1) {
      const shape = mediaShapes[0];
      setSelectedImageId((prev) => (prev === shape.id ? prev : shape.id));

      const bounds = editor.getShapePageBounds(shape.id);
      if (bounds) {
        const screenPoint = editor.pageToScreen({ x: bounds.x + bounds.w / 2, y: bounds.y });
        commitPosition({
          x: screenPoint.x,
          y: screenPoint.y - 60,
        });
      }
    } else if (mediaShapes.length > 1) {
      setSelectedImageId((prev) => (prev === null ? prev : null));
      const selectionBounds = editor.getSelectionPageBounds();
      if (selectionBounds) {
        const screenPoint = editor.pageToScreen({
          x: selectionBounds.x + selectionBounds.w / 2,
          y: selectionBounds.y,
        });
        commitPosition({
          x: screenPoint.x,
          y: screenPoint.y - 60,
        });
      }
    } else {
      setSelectedImageId((prev) => (prev === null ? prev : null));
      commitPosition(null);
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

    duplicateShapesWithOffset(editor, [shape.id]);
    requestCanvasSave();
  };

  const getSelectedExportSource = () => {
    const shape = getSelectedShape();
    if (!shape) return null;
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

    return { shapeId: shape.id, url: downloadUrl, fileName };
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
    if (shape?.type !== "image") return;
    onStartAnnotationEdit?.(shape.id);
  };

  const handlePinMode = () => {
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
    if (shape?.type === "image") onStartPinMode?.(shape.id);
  };

  const handleMockup = () => {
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
    if (shape?.type === "image") onStartMockup?.(shape.id);
  };

  const handleDecompose = async () => {
    if (isSessionPending || !session?.user.id || decomposeSubmittingRef.current) return;
    const shape = getSelectedShape();
    if (shape?.type !== "image") return;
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
    if (shape?.type !== "image") return;
    onStartCrop?.(shape.id);
  };

  const handleCompress = () => {
    const shape = getSelectedShape();
    if (shape?.type !== "image") return;
    const meta = getSelectedImageMeta();
    if (
      meta?.source === "generating" ||
      meta?.source === "decomposing" ||
      meta?.source === "uploading" ||
      meta?.source === "draft"
    ) {
      return;
    }
    onStartCompress?.(shape.id);
  };

  const handleExpand = () => {
    const shape = getSelectedShape();
    const imageData = getSelectedAssetUrl();
    if (shape?.type !== "image" || !imageData || !projectId) return;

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
  const handleVideoPreview = () => {
    const shape = getSelectedShape();
    if (shape?.type !== "video") return;
    const target = getCanvasMediaTarget(editor, shape.id);
    if (target) mediaPreview?.openPreview(target);
  };
  const handleSaveToAssets = () => {
    const meta = getSelectedImageMeta();
    if (!meta?.imageId) return;
    saveFromCanvas.mutate({ aiImageId: meta.imageId });
  };

  const { handleUpscale, getUpscaleOptions } = useToolbarUpscale({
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
  const canvasViewport = editor.getViewportScreenBounds();
  const chatInset = getAgentPanelInset(chatOpen, chatWidth, canvasViewport.w);
  const viewport = {
    ...canvasViewport,
    x: canvasViewport.x + chatInset,
    w: Math.max(0, canvasViewport.w - chatInset),
  };
  const compact = viewport.w < 600 || isZoomCompact;
  const selectedBounds = selectedImageId
    ? editor.getShapePageBounds(selectedImageId as TLShapeId)
    : null;
  const screenTopLeft = selectedBounds
    ? editor.pageToScreen({ x: selectedBounds.x, y: selectedBounds.y })
    : null;
  const screenBottomRight = selectedBounds
    ? editor.pageToScreen({
        x: selectedBounds.x + selectedBounds.w,
        y: selectedBounds.y + selectedBounds.h,
      })
    : null;
  const singlePosition =
    screenTopLeft && screenBottomRight
      ? getImageToolbarPosition(
          {
            left: screenTopLeft.x,
            top: screenTopLeft.y,
            right: screenBottomRight.x,
            bottom: screenBottomRight.y,
          },
          viewport,
          toolbarSize,
          topBarBottom,
        )
      : null;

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

  const toolbarButtonClassName =
    "inline-flex h-8 min-w-8 shrink-0 items-center justify-center gap-1.5 rounded-full [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11 bg-transparent px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  if (isMultiSelect ? allPlaceholders : isPlaceholder) {
    return null;
  }

  if (isMultiSelect) {
    return (
      <MultiSelectToolbar editor={editor} shapes={selectedMediaShapes} position={toolbarPosition} />
    );
  }
  if (!singlePosition || viewport.w < 160) return null;

  return (
    <TooltipProvider delayDuration={150}>
      <div
        ref={setToolbarElement}
        role="toolbar"
        aria-label={t(isVideo ? "floatingToolbar.videoActions" : "floatingToolbar.imageActions")}
        className="pointer-events-auto fixed z-50 flex w-max max-w-[calc(100vw-16px)] flex-wrap items-center justify-center gap-0.5 whitespace-nowrap rounded-full border border-border/80 bg-popover/95 px-1.5 py-1 backdrop-blur-md overscroll-contain"
        style={{
          left: singlePosition.x,
          top: singlePosition.y,
          maxWidth: Math.max(0, viewport.w - 16),
          transform: "translateX(-50%)",
        }}
        onPointerDown={(event) => event.stopPropagation()}
        onWheel={(event) => {
          if (event.deltaX) event.preventDefault();
          event.stopPropagation();
        }}
      >
        {isVideo ? (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleVideoPreview}
                  className={toolbarButtonClassName}
                  aria-label={t("videoPreview.open")}
                >
                  <ArrowsOutSimpleIcon className="h-4 w-4" />
                  {!compact && <span>{t("videoPreview.open")}</span>}
                </button>
              </TooltipTrigger>
              {compact && <TooltipContent side="top">{t("videoPreview.open")}</TooltipContent>}
            </Tooltip>
            <button
              type="button"
              className={toolbarButtonClassName}
              aria-label={t("videoPreview.togglePlayback")}
              title={t("videoPreview.togglePlayback")}
              onClick={() => {
                const shape = getSelectedShape();
                const target = shape && getCanvasMediaTarget(editor, shape.id);
                if (target) mediaPreview?.session.togglePlayback(target);
              }}
            >
              <PlayPauseIcon className="h-4 w-4" />
              {!compact && <span>{t("videoPreview.togglePlayback")}</span>}
            </button>
            <FloatingToolbarVideoEditButton onActivate={handleVideoEdit} compact={compact} />
          </>
        ) : (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={(event) => {
                    const shape = getSelectedShape();
                    const target = shape && getCanvasMediaTarget(editor, shape.id);
                    if (!target) return;
                    event.currentTarget.focus();
                    mediaPreview?.openPreview(target, event.currentTarget);
                  }}
                  className={toolbarButtonClassName}
                  aria-label={t("imagePreview.open")}
                >
                  <ArrowsOutSimpleIcon className="h-4 w-4" />
                  {!compact && <span>{t("imagePreview.open")}</span>}
                </button>
              </TooltipTrigger>
              {compact && <TooltipContent side="top">{t("imagePreview.open")}</TooltipContent>}
            </Tooltip>
            <FloatingToolbarRemixButton
              status={remixStatus}
              onActivate={onActivateRemix}
              compact={compact}
            />
            {onStartPinMode ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={handlePinMode}
                    className={toolbarButtonClassName}
                    aria-label={t("floatingToolbar.pinToChat")}
                    data-image-pin-entry
                  >
                    <MapPinIcon className="h-4 w-4" />
                    {!compact && <span>{t("floatingToolbar.pinToChat")}</span>}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">{t("floatingToolbar.pinToChatHelp")}</TooltipContent>
              </Tooltip>
            ) : null}
            {onStartMockup ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={handleMockup}
                    className={toolbarButtonClassName}
                    aria-label={t("floatingToolbar.mockup")}
                    data-image-mockup-entry
                  >
                    <TShirtIcon className="h-4 w-4" />
                    {!compact && <span>{t("floatingToolbar.mockup")}</span>}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">{t("floatingToolbar.mockupHelp")}</TooltipContent>
              </Tooltip>
            ) : null}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleAnnotationEdit}
                  className={toolbarButtonClassName}
                  aria-label={t("floatingToolbar.annotationEdit")}
                >
                  <PencilSimpleIcon className="h-4 w-4" />
                  {!compact && <span>{t("floatingToolbar.annotationEdit")}</span>}
                </button>
              </TooltipTrigger>
              {compact && (
                <TooltipContent side="top">{t("floatingToolbar.drawToEditHelp")}</TooltipContent>
              )}
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleCrop}
                  className={toolbarButtonClassName}
                  aria-label={t("floatingToolbar.crop")}
                >
                  <CropIcon className="h-4 w-4" />
                  {!compact && <span>{t("floatingToolbar.crop")}</span>}
                </button>
              </TooltipTrigger>
              {compact && <TooltipContent side="top">{t("floatingToolbar.crop")}</TooltipContent>}
            </Tooltip>
          </>
        )}
        <MediaExportButton
          isVideo={isVideo}
          compact={compact}
          buttonClassName={toolbarButtonClassName}
          getSource={getSelectedExportSource}
        />
        <FloatingToolbarMoreMenu
          isVideo={isVideo}
          compact={compact}
          buttonClassName={toolbarButtonClassName}
          upscaleOptions={getUpscaleOptions()}
          isDecomposing={isDecomposing}
          isRemovingBackground={isRemovingBackground}
          isSaving={saveFromCanvas.isPending}
          canSaveToAssets={Boolean(currentMeta?.imageId)}
          onExpand={handleExpand}
          onUpscale={handleUpscale}
          onRemoveBackground={handleRemoveBackground}
          onDecompose={handleDecompose}
          onCompress={handleCompress}
          onCopy={handleCopy}
          onSaveToAssets={handleSaveToAssets}
        />
      </div>
    </TooltipProvider>
  );
}
