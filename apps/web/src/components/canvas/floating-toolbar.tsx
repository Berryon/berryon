import {
  ArrowsOutSimpleIcon,
  MapPinIcon,
  PencilSimpleIcon,
  PlayPauseIcon,
  SelectionForegroundIcon,
} from "@phosphor-icons/react";
import { quoteFixedOperationMicroUsd } from "@repo/shared";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useSaveFromCanvas } from "@/hooks/use-assets";
import { useSession } from "@/lib/auth-client";
import { duplicateShapesWithOffset } from "@/lib/canvas-duplicate";
import { requestCanvasSave } from "@/lib/canvas-events";
import { promptFirstPurchase } from "@/lib/first-purchase";
import type { ImageMeta } from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { useCanvasMediaPreview } from "./canvas-media-preview";
import { getCanvasMediaTarget } from "./canvas-media-target";
import type { CanvasQuickEditMode } from "./canvas-remix";
import { runDecompose } from "./floating-toolbar-handlers";
import {
  FloatingToolbarMoreMenu,
  FloatingToolbarSplitLayersButton,
  FloatingToolbarUpscaleButton,
} from "./floating-toolbar-more-menu";
import { FloatingToolbarRemixButton } from "./floating-toolbar-remix-button";
import { FloatingToolbarVideoEditButton } from "./floating-toolbar-video-edit-button";
import { MediaExportButton } from "./media-export-button";
import { MultiSelectToolbar } from "./multi-select-toolbar";
import type { StudioTab } from "./studio-mask-utils";
import { getToolbarImageActions } from "./toolbar-image-actions";
import { useCanvasCost } from "./use-canvas-cost";
import { useMediaToolbarLayout } from "./use-media-toolbar-layout";
import { useToolbarRemoveBackground } from "./use-toolbar-remove-background";
import { useToolbarUpscale } from "./use-toolbar-upscale";
import { useToolbarVectorize } from "./use-toolbar-vectorize";

export interface FloatingToolbarProps {
  isDragging: boolean;
  onStartCrop?: (shapeId: TLShapeId) => void;
  onStartExpand?: (shapeId: TLShapeId) => void;
  quickEditMode: CanvasQuickEditMode | null;
  onActivateQuickEdit: (mode?: CanvasQuickEditMode) => void;
  onStartEditText?: (shapeId: TLShapeId) => void;
  onStartAdjust?: (shapeId: TLShapeId) => void;
  onStartAnnotationEdit?: (shapeId: TLShapeId) => void;
  onStartStudioEdit?: (shapeId: TLShapeId, initialTab?: StudioTab) => void;
  onStartPinMode?: (shapeId: TLShapeId) => void;
  onStartMockup?: (shapeId: TLShapeId) => void;
  onStartVectorize?: (shapeId: TLShapeId) => void;
  onStartCompress?: (shapeId: TLShapeId) => void;
  onStartVideoEdit?: (shapeId: TLShapeId) => void;
}

export { useDockSafeViewport } from "./use-media-toolbar-layout";
export function FloatingToolbar(props: FloatingToolbarProps) {
  const {
    isDragging,
    onStartCrop,
    onStartExpand,
    quickEditMode,
    onActivateQuickEdit,
    onStartPinMode,
    onStartCompress,
    onStartVideoEdit,
    onStartVectorize,
  } = props;
  const editor = useEditor();
  const mediaPreview = useCanvasMediaPreview();
  const { data: session, isPending: isSessionPending } = useSession();
  const decomposeSubmittingRef = useRef(false);
  const { t } = useTranslation("canvas");
  const quoteCost = useCanvasCost();
  const backgroundRemoval = quoteCost(
    () => quoteFixedOperationMicroUsd("background-remove").microUsd,
  );
  const editMode = useAIStore((s) => s.editMode);
  const infoShapeId = useAIStore((s) => s.infoShapeId);
  const projectId = useAIStore((s) => s.projectId);
  const decomposeContext = useGenerationTaskStore((s) => s.decomposeContext);
  const saveFromCanvas = useSaveFromCanvas();
  const {
    selectedImageId,
    selectedMediaShapes,
    toolbarPosition,
    setToolbarElement,
    getSelectedShape,
    getSelectedAssetUrl,
    getSelectedImageMeta,
    isMultiSelect,
    currentMeta,
    isUploading,
    isVideo,
    viewport,
    compact,
    singlePosition,
  } = useMediaToolbarLayout(editor);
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

  const {
    handleAnnotationEdit,
    handlePinMode,
    handleMockup,
    handleEraser,
    handleEditText,
    handleAdjust,
    handleFlip,
    handleRotate90,
  } = getToolbarImageActions({
    editor,
    props,
    t,
    getSelectedShape,
    getSelectedAssetUrl,
    getSelectedImageMeta,
    projectId,
  });
  const handleDecompose = async (approvedMicroUsd?: number) => {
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
          approvedMicroUsd,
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
  const handleMediaPreview = (opener?: HTMLElement | null) => {
    const shape = getSelectedShape();
    const target = shape && getCanvasMediaTarget(editor, shape.id);
    if (target) mediaPreview?.openPreview(target, opener);
  };

  const handleSaveToAssets = () => {
    const meta = getSelectedImageMeta();
    if (!meta?.imageId) return;
    saveFromCanvas.mutate({ aiImageId: meta.imageId });
  };

  const { handleVectorize } = useToolbarVectorize({
    t,
    getSelectedShape,
    getSelectedImageMeta,
    onStartVectorize,
  });
  const { handleUpscale, getUpscaleSections } = useToolbarUpscale({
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

  const renderMoreMenu = () => (
    <FloatingToolbarMoreMenu
      handoffScope={selectedImageId}
      isVideo={isVideo}
      compact={compact}
      buttonClassName={toolbarButtonClassName}
      isSaving={saveFromCanvas.isPending}
      canSaveToAssets={Boolean(currentMeta?.imageId)}
      onExpand={handleExpand}
      onEraser={handleEraser}
      onEditText={handleEditText}
      onVectorize={handleVectorize}
      onCrop={handleCrop}
      onAdjust={handleAdjust}
      onMotion={() => onActivateQuickEdit("video")}
      onFlipHorizontal={() => handleFlip("flipX")}
      onFlipVertical={() => handleFlip("flipY")}
      onRotate90={handleRotate90}
      onMockup={handleMockup}
      onCompress={handleCompress}
      onPreview={() => handleMediaPreview()}
      onCopy={handleCopy}
      onSaveToAssets={handleSaveToAssets}
    />
  );

  if (isMultiSelect) {
    return (
      <MultiSelectToolbar
        editor={editor}
        shapes={selectedMediaShapes}
        position={toolbarPosition}
        safeViewport={viewport}
      />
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
                  onClick={() => handleMediaPreview()}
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
            <MediaExportButton
              isVideo
              compact={compact}
              buttonClassName={toolbarButtonClassName}
              getSource={getSelectedExportSource}
            />
            {renderMoreMenu()}
          </>
        ) : (
          <>
            <FloatingToolbarRemixButton
              active={quickEditMode === "image"}
              onActivate={() => onActivateQuickEdit("image")}
              compact={compact}
            />
            <FloatingToolbarUpscaleButton
              compact={compact}
              buttonClassName={toolbarButtonClassName}
              sections={getUpscaleSections()}
              onUpscale={handleUpscale}
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => void handleRemoveBackground(backgroundRemoval.approvedMicroUsd)}
                  disabled={isRemovingBackground}
                  aria-busy={isRemovingBackground}
                  className={toolbarButtonClassName}
                  aria-label={t("floatingToolbar.removeBackground")}
                >
                  {isRemovingBackground ? (
                    <BerryOrbit />
                  ) : (
                    <SelectionForegroundIcon className="h-4 w-4" />
                  )}
                  {!compact && <span>{t("floatingToolbar.removeBackground")}</span>}
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">
                {[t("floatingToolbar.removeBackground"), backgroundRemoval.cost]
                  .filter(Boolean)
                  .join(" · ")}
              </TooltipContent>
            </Tooltip>
            <FloatingToolbarSplitLayersButton
              compact={compact}
              buttonClassName={toolbarButtonClassName}
              isDecomposing={isDecomposing}
              onDecompose={handleDecompose}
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
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleAnnotationEdit}
                  className={toolbarButtonClassName}
                  aria-label={t("floatingToolbar.studioEdit")}
                >
                  <PencilSimpleIcon className="h-4 w-4" />
                  {!compact && <span>{t("floatingToolbar.studioEdit")}</span>}
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">{t("floatingToolbar.studioEditHelp")}</TooltipContent>
            </Tooltip>
            {renderMoreMenu()}
            <MediaExportButton
              isVideo={false}
              compact={compact}
              buttonClassName={toolbarButtonClassName}
              getSource={getSelectedExportSource}
            />
          </>
        )}
      </div>
    </TooltipProvider>
  );
}
