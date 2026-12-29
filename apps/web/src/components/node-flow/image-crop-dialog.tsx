import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AspectRatioIcon } from "@/components/canvas/aspect-ratio-icon";
import { CdnImage } from "@/components/common/cdn-image";
import {
  applyCropHandleDrag,
  type CropHandle,
  clampCropRect,
  type NormalizedCropRect,
} from "@/lib/image-crop-utils";
import {
  applyCropHandleDragWithRatio,
  constrainCropToRatio,
  cropRatioLabel,
  initialCropRect,
  NODE_FLOW_CROP_RATIOS,
  type NodeFlowCropRatioId,
  normalizedRatioForId,
  sanitizeImageAspect,
} from "@/lib/node-flow-crop-ratio";
import type {
  NodeFlowCropDialogProps,
  NodeFlowImageEditSource,
} from "@/lib/node-flow-image-edit-types";
import { cn } from "@/lib/utils";
import { MediaToolDialog, ToolChoices, ToolField } from "./media-tool-dialog";

const HANDLES: Array<{ id: CropHandle; labelKey: string; className: string }> = [
  { id: "top-left", labelKey: "handleTopLeft", className: "top-0 left-0 cursor-nwse-resize" },
  { id: "top", labelKey: "handleTop", className: "top-0 left-1/2 cursor-ns-resize" },
  { id: "top-right", labelKey: "handleTopRight", className: "top-0 left-full cursor-nesw-resize" },
  { id: "right", labelKey: "handleRight", className: "top-1/2 left-full cursor-ew-resize" },
  {
    id: "bottom-right",
    labelKey: "handleBottomRight",
    className: "top-full left-full cursor-nwse-resize",
  },
  { id: "bottom", labelKey: "handleBottom", className: "top-full left-1/2 cursor-ns-resize" },
  {
    id: "bottom-left",
    labelKey: "handleBottomLeft",
    className: "top-full left-0 cursor-nesw-resize",
  },
  { id: "left", labelKey: "handleLeft", className: "top-1/2 left-0 cursor-ew-resize" },
];

interface CropDragState {
  handle: CropHandle;
  startX: number;
  startY: number;
  startCrop: NormalizedCropRect;
  frameWidth: number;
  frameHeight: number;
  normalizedRatio: number | null;
}

/**
 * Local crop dialog for /flows image nodes (IM06). Pure UI + normalized geometry: it never touches
 * the node document, the network (beyond the CDN preview), generation tasks, or storage.
 */
export function NodeFlowCropDialog(props: NodeFlowCropDialogProps) {
  const { open, source } = props;
  if (!open || !source) return null;
  // A new target (node or media url) gets a fresh session: crop, ratio, failure and pending state.
  return (
    <CropDialogSession
      key={`${source.nodeId}:${source.url}`}
      {...props}
      source={source}
      open={open}
    />
  );
}

type CropDialogSessionProps = NodeFlowCropDialogProps & {
  source: NodeFlowImageEditSource;
  open: true;
};

function CropDialogSession({ source, onOpenChange, onConfirm }: CropDialogSessionProps) {
  const { t } = useTranslation("nodeFlow");
  const [crop, setCrop] = useState<NormalizedCropRect>(() => initialCropRect());
  const [ratioId, setRatioId] = useState<NodeFlowCropRatioId>("free");
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<CropDragState | null>(null);
  const pendingRef = useRef(false);
  pendingRef.current = pending;

  const width = source.width > 0 ? source.width : (naturalSize?.width ?? 0);
  const height = source.height > 0 ? source.height : (naturalSize?.height ?? 0);
  const imageAspect = sanitizeImageAspect(width, height);
  const normalizedRatio = normalizedRatioForId(ratioId, imageAspect);
  const requestClose = () => {
    if (pendingRef.current) return;
    onOpenChange(false);
  };

  const handleImageLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    if (source.width > 0 && source.height > 0) return;
    const image = event.currentTarget;
    if (image.naturalWidth > 0 && image.naturalHeight > 0)
      setNaturalSize({ width: image.naturalWidth, height: image.naturalHeight });
  };

  const selectRatio = (next: NodeFlowCropRatioId) => {
    if (pending) return;
    setRatioId(next);
    const nextRatio = normalizedRatioForId(next, imageAspect);
    if (nextRatio !== null) setCrop((current) => constrainCropToRatio(current, nextRatio));
  };

  const startDrag = (handle: CropHandle) => (event: React.PointerEvent<HTMLButtonElement>) => {
    if (pendingRef.current || event.button !== 0) return;
    const frame = frameRef.current?.getBoundingClientRect();
    if (!frame || frame.width <= 0 || frame.height <= 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      handle,
      startX: event.clientX,
      startY: event.clientY,
      startCrop: crop,
      frameWidth: frame.width,
      frameHeight: frame.height,
      normalizedRatio,
    };
  };

  const moveDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const delta = {
      dx: (event.clientX - drag.startX) / drag.frameWidth,
      dy: (event.clientY - drag.startY) / drag.frameHeight,
    };
    setCrop(
      drag.normalizedRatio === null
        ? applyCropHandleDrag(drag.startCrop, drag.handle, delta)
        : applyCropHandleDragWithRatio(drag.startCrop, drag.handle, delta, drag.normalizedRatio),
    );
  };

  const endDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const runConfirm = async (rect: NormalizedCropRect) => {
    setPending(true);
    setFailed(false);
    try {
      await onConfirm(rect);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };

  const outputWidth = Math.round(crop.w * width);
  const outputHeight = Math.round(crop.h * height);

  return (
    <MediaToolDialog
      nodeId={source.nodeId}
      title={t("imageTools.cropTitle")}
      busy={pending}
      closable={!pending}
      onClose={requestClose}
      error={failed && t("imageTools.cropFailed")}
      submit={{
        label: t("imageTools.apply"),
        disabled: pending,
        onSubmit: () => void runConfirm(clampCropRect(crop)),
      }}
      preview={
        <div
          ref={frameRef}
          className="relative isolate w-full max-sm:[--preview-height:26dvh] sm:[--preview-height:min(56dvh,520px)]"
          style={{
            aspectRatio: String(imageAspect),
            maxWidth: `calc(var(--preview-height) * ${imageAspect})`,
          }}
        >
          <CdnImage
            src={source.url}
            alt={source.title}
            className="block h-full w-full select-none object-contain"
            draggable={false}
            onLoad={handleImageLoad}
          />
          <div
            className="absolute border border-foreground shadow-[0_0_0_100vmax_hsl(var(--background)/0.65)]"
            style={{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.w * 100}%`,
              height: `${crop.h * 100}%`,
            }}
          >
            {HANDLES.map((handle) => (
              <button
                key={handle.id}
                type="button"
                className={cn(
                  "absolute size-6 -translate-x-1/2 -translate-y-1/2 touch-none rounded-sm outline-hidden before:absolute before:inset-[7px] before:rounded-[2px] before:bg-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                  handle.className,
                )}
                data-handle={handle.id}
                aria-label={t(`imageTools.${handle.labelKey}`)}
                disabled={pending}
                onPointerDown={startDrag(handle.id)}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
              />
            ))}
          </div>
        </div>
      }
    >
      <ToolField label={t("aiEdit.ratio")} aside={`${outputWidth} × ${outputHeight}`}>
        <div className="grid gap-1.5">
          {[NODE_FLOW_CROP_RATIOS.slice(0, 2), NODE_FLOW_CROP_RATIOS.slice(2)].map((group) => (
            <ToolChoices
              key={group[0]?.id}
              max={5}
              value={ratioId}
              onChange={selectRatio}
              disabled={pending}
              options={group.map((option) => ({
                value: option.id,
                label: option.labelKey ? t(option.labelKey) : cropRatioLabel(option),
                icon: option.labelKey ? undefined : <AspectRatioIcon ratio={option.id} size={20} />,
              }))}
            />
          ))}
        </div>
      </ToolField>
    </MediaToolDialog>
  );
}
