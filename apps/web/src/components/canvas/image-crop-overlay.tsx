import { CheckIcon, XIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLImageShape, type TLShapeId, useEditor, useValue } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { buildImageTransformCss } from "@/lib/image-adjustments";
import type { ImageMeta } from "@/lib/image-assets";
import { applyImageCrop } from "@/lib/image-crop-handler";
import {
  applyCropHandleDrag,
  type CropHandle,
  clampCropRect,
  DEFAULT_CROP_RECT,
  getImageEditRegion,
  type NormalizedCropRect,
} from "@/lib/image-crop-utils";
import { shouldDeferImageToolKey } from "@/lib/interaction-keys";
import { useAgentStore } from "@/stores/use-agent-store";
import { focusAnnotationShape, getEditingViewport } from "./annotation-edit-overlay-layout";
import { PendingActionLabel } from "./pending-action-label";

interface ScreenBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ImageCropOverlayProps {
  projectId: string;
  shapeId: TLShapeId;
  onClose: (options?: { restoreView?: boolean }) => void;
}

const HANDLES: Array<{ id: CropHandle; className: string; cursor: string }> = [
  { id: "top-left", className: "-left-2 -top-2", cursor: "nwse-resize" },
  { id: "top", className: "left-1/2 -top-2 -translate-x-1/2", cursor: "ns-resize" },
  { id: "top-right", className: "-right-2 -top-2", cursor: "nesw-resize" },
  { id: "right", className: "-right-2 top-1/2 -translate-y-1/2", cursor: "ew-resize" },
  { id: "bottom-right", className: "-bottom-2 -right-2", cursor: "nwse-resize" },
  { id: "bottom", className: "-bottom-2 left-1/2 -translate-x-1/2", cursor: "ns-resize" },
  { id: "bottom-left", className: "-bottom-2 -left-2", cursor: "nesw-resize" },
  { id: "left", className: "-left-2 top-1/2 -translate-y-1/2", cursor: "ew-resize" },
];
const GRID_CELLS = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];

function getScreenBounds(editor: ReturnType<typeof useEditor>, shapeId: TLShapeId) {
  const bounds = editor.getShapePageBounds(shapeId);
  if (!bounds) return null;
  const topLeft = editor.pageToScreen({ x: bounds.x, y: bounds.y });
  const bottomRight = editor.pageToScreen({ x: bounds.x + bounds.w, y: bounds.y + bounds.h });
  return {
    x: topLeft.x,
    y: topLeft.y,
    w: bottomRight.x - topLeft.x,
    h: bottomRight.y - topLeft.y,
  };
}

function cropToStyle(crop: NormalizedCropRect, bounds: ScreenBounds) {
  return {
    left: bounds.x + bounds.w * crop.x,
    top: bounds.y + bounds.h * crop.y,
    width: bounds.w * crop.w,
    height: bounds.h * crop.h,
  };
}

export function ImageCropOverlay({ projectId, shapeId, onClose }: ImageCropOverlayProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const [crop, setCrop] = useState<NormalizedCropRect>(DEFAULT_CROP_RECT);
  const [screenBounds, setScreenBounds] = useState<ScreenBounds | null>(() =>
    getScreenBounds(editor, shapeId),
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const panelWidth = useAgentStore((state) => state.agentPanelWidth);
  const panelOpen = useAgentStore((state) => state.isOpen);
  const viewport = useValue("crop viewport", () => getEditingViewport(editor), [
    editor,
    panelWidth,
    panelOpen,
  ]);
  const dragRef = useRef<{
    handle: CropHandle;
    startX: number;
    startY: number;
    startCrop: NormalizedCropRect;
  } | null>(null);

  useEffect(() => {
    editor.setCurrentTool("hand");
    return () => {
      if (!editor.isDisposed) editor.setCurrentTool("select");
    };
  }, [editor]);

  useEffect(() => {
    const updateBounds = () => {
      const next = getScreenBounds(editor, shapeId);
      setScreenBounds(next);
      if (!next) onClose();
    };
    updateBounds();
    const dispose = editor.store.listen(updateBounds);
    return () => dispose();
  }, [editor, onClose, shapeId]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (shouldDeferImageToolKey(event)) return;
      if (event.key === "Escape" && !isProcessing) {
        onClose({ restoreView: true });
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isProcessing, onClose]);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || !screenBounds) return;
      const dx = (event.clientX - drag.startX) / screenBounds.w;
      const dy = (event.clientY - drag.startY) / screenBounds.h;
      setCrop(applyCropHandleDrag(drag.startCrop, drag.handle, { dx, dy }));
    };

    const handlePointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [screenBounds]);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent, handle: CropHandle) => {
      if (isProcessing || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = {
        handle,
        startX: event.clientX,
        startY: event.clientY,
        startCrop: crop,
      };
    },
    [crop, isProcessing],
  );

  const handleConfirm = async () => {
    const shape = editor.getShape(shapeId);
    if (shape?.type !== "image") return;
    const imageShape = shape as TLImageShape;
    const asset = imageShape.props.assetId ? editor.getAsset(imageShape.props.assetId) : null;
    const imageUrl = asset?.type === "image" ? asset.props.src : null;
    if (!imageUrl) return;

    setIsProcessing(true);
    try {
      const resultId = await applyImageCrop({
        editor,
        projectId,
        shape: imageShape,
        imageUrl,
        crop: clampCropRect(crop),
      });
      if (!resultId) {
        onClose();
        return;
      }
      focusAnnotationShape(editor, resultId, 180);
      toast.success(t("crop.success"));
      onClose({ restoreView: false });
    } catch (error) {
      const message = error instanceof Error ? error.message : t("crop.failed");
      toast.error(message);
      setIsProcessing(false);
    }
  };

  const shape = editor.getShape(shapeId);
  const imageShape = shape?.type === "image" ? (shape as TLImageShape) : null;
  const meta = imageShape ? (imageShape.meta as ImageMeta | undefined) : undefined;
  const asset = imageShape?.props.assetId ? editor.getAsset(imageShape.props.assetId) : null;
  const imageUrl = asset?.type === "image" ? asset.props.src : null;
  const title = meta?.name || t("crop.title");

  if (!screenBounds || !imageUrl || !imageShape) return null;

  const { topLeft, bottomRight, flipX = false, flipY = false } = getImageEditRegion(imageShape);
  const regionWidth = Math.max(1e-6, bottomRight.x - topLeft.x);
  const regionHeight = Math.max(1e-6, bottomRight.y - topLeft.y);

  const frame = cropToStyle(crop, screenBounds);
  const imageMaskStyle = {
    left: screenBounds.x,
    top: screenBounds.y,
    width: screenBounds.w,
    height: screenBounds.h,
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-70 overflow-hidden" data-image-crop-overlay>
      <div className="absolute inset-0 bg-background/72 backdrop-blur-[2px]" />
      <div
        className="absolute rounded-xl border border-border/70 shadow-[0_28px_60px_rgba(0,0,0,0.38)]"
        style={imageMaskStyle}
      />
      <div
        className="absolute overflow-hidden rounded-xl"
        style={{ ...imageMaskStyle, transform: buildImageTransformCss({ flipX, flipY }) }}
      >
        <CdnImage
          src={imageUrl}
          alt=""
          className="absolute max-w-none object-fill"
          style={{
            left: `${(-100 * topLeft.x) / regionWidth}%`,
            top: `${(-100 * topLeft.y) / regionHeight}%`,
            width: `${100 / regionWidth}%`,
            height: `${100 / regionHeight}%`,
          }}
          draggable={false}
        />
      </div>
      <div
        className="absolute bg-background/62"
        style={{
          left: screenBounds.x,
          top: screenBounds.y,
          width: screenBounds.w,
          height: Math.max(0, frame.top - screenBounds.y),
        }}
      />
      <div
        className="absolute bg-background/62"
        style={{
          left: screenBounds.x,
          top: frame.top + frame.height,
          width: screenBounds.w,
          height: Math.max(0, screenBounds.y + screenBounds.h - frame.top - frame.height),
        }}
      />
      <div
        className="absolute bg-background/62"
        style={{
          left: screenBounds.x,
          top: frame.top,
          width: Math.max(0, frame.left - screenBounds.x),
          height: frame.height,
        }}
      />
      <div
        className="absolute bg-background/62"
        style={{
          left: frame.left + frame.width,
          top: frame.top,
          width: Math.max(0, screenBounds.x + screenBounds.w - frame.left - frame.width),
          height: frame.height,
        }}
      />

      <div
        className="absolute border-2 border-primary shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
        style={frame}
      >
        <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
          {GRID_CELLS.map((cell) => (
            <div key={cell} className="border border-primary/25" />
          ))}
        </div>
        {HANDLES.map((handle) => (
          <button
            key={handle.id}
            type="button"
            aria-label={t("crop.dragHandle")}
            disabled={isProcessing}
            className={`pointer-events-auto touch-none absolute h-4 w-4 rounded-full border border-background bg-primary shadow-[0_2px_8px_rgba(0,0,0,0.45)] ${handle.className}`}
            style={{ cursor: handle.cursor }}
            onPointerDown={(event) => handlePointerDown(event, handle.id)}
          />
        ))}
      </div>

      <div
        className="pointer-events-auto absolute flex -translate-x-1/2 items-center gap-2 rounded-full border border-border/80 bg-popover/95 px-3 py-2 text-foreground shadow-[0_18px_40px_rgba(0,0,0,0.36)] backdrop-blur-xl"
        style={{
          left: viewport.x + viewport.w / 2,
          top: Math.max(
            64,
            Math.min(viewport.y + viewport.h - 72, screenBounds.y + screenBounds.h + 18),
          ),
          maxWidth: viewport.w - 24,
        }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="max-w-[220px] truncate px-2 text-sm font-medium">{title}</div>
        <div className="h-5 w-px bg-border/80" />
        <button
          type="button"
          disabled={isProcessing}
          onClick={() => onClose({ restoreView: true })}
          className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground disabled:opacity-50"
        >
          <XIcon className="h-4 w-4" />
          {t("crop.cancel")}
        </button>
        <button
          type="button"
          disabled={isProcessing}
          onClick={() => setCrop(DEFAULT_CROP_RECT)}
          className="inline-flex h-8 items-center rounded-full px-3 text-sm text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground disabled:opacity-50"
        >
          {t("crop.reset")}
        </button>
        <button
          type="button"
          aria-busy={isProcessing}
          disabled={isProcessing}
          onClick={handleConfirm}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-70"
        >
          {isProcessing ? <BerryOrbit /> : <CheckIcon className="h-4 w-4" />}
          <PendingActionLabel
            pending={isProcessing}
            label={t("crop.confirm")}
            pendingLabel={t("crop.processing")}
          />
        </button>
      </div>
    </div>
  );
}
