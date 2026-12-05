import { CaretDownIcon, CropIcon, SpinnerGapIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import "./image-crop-dialog.css";

const HANDLES: Array<{ id: CropHandle; labelKey: string }> = [
  { id: "top-left", labelKey: "imageTools.handleTopLeft" },
  { id: "top", labelKey: "imageTools.handleTop" },
  { id: "top-right", labelKey: "imageTools.handleTopRight" },
  { id: "right", labelKey: "imageTools.handleRight" },
  { id: "bottom-right", labelKey: "imageTools.handleBottomRight" },
  { id: "bottom", labelKey: "imageTools.handleBottom" },
  { id: "bottom-left", labelKey: "imageTools.handleBottomLeft" },
  { id: "left", labelKey: "imageTools.handleLeft" },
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
  const [attempt, setAttempt] = useState<NormalizedCropRect | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<CropDragState | null>(null);
  const pendingRef = useRef(false);
  pendingRef.current = pending;

  const width = source.width > 0 ? source.width : (naturalSize?.width ?? 0);
  const height = source.height > 0 ? source.height : (naturalSize?.height ?? 0);
  const imageAspect = sanitizeImageAspect(width, height);
  const normalizedRatio = normalizedRatioForId(ratioId, imageAspect);
  const ratioLabel = (() => {
    const option =
      NODE_FLOW_CROP_RATIOS.find((candidate) => candidate.id === ratioId) ??
      NODE_FLOW_CROP_RATIOS[0];
    return option.labelKey ? t(option.labelKey) : cropRatioLabel(option);
  })();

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
    setAttempt(rect);
    try {
      await onConfirm(rect);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent
        className="nf-crop-dialog"
        data-pending={pending || undefined}
        hideCloseButton={pending}
        onEscapeKeyDown={(event) => {
          if (pending) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("imageTools.cropTitle")}</DialogTitle>
          <DialogDescription>{t("imageTools.cropHint")}</DialogDescription>
        </DialogHeader>

        <div className="nf-crop-toolbar">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="nf-crop-ratio-trigger"
                disabled={pending}
                aria-label={ratioLabel}
              >
                <CropIcon className="h-4 w-4" aria-hidden />
                <span>{ratioLabel}</span>
                <CaretDownIcon className="h-3 w-3" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-36">
              <DropdownMenuRadioGroup
                value={ratioId}
                onValueChange={(value) => selectRatio(value as NodeFlowCropRatioId)}
              >
                {NODE_FLOW_CROP_RATIOS.map((option) => (
                  <DropdownMenuRadioItem key={option.id} value={option.id} disabled={pending}>
                    {option.labelKey ? t(option.labelKey) : cropRatioLabel(option)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="nf-crop-stage">
          <div
            ref={frameRef}
            className="nf-crop-frame"
            style={{
              aspectRatio: String(imageAspect),
              maxWidth: `calc(52vh * ${imageAspect})`,
            }}
          >
            <CdnImage
              src={source.url}
              alt={source.title}
              className="nf-crop-image"
              draggable={false}
              onLoad={handleImageLoad}
            />
            <div
              className="nf-crop-box"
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
                  className="nf-crop-handle"
                  data-handle={handle.id}
                  aria-label={t(handle.labelKey)}
                  disabled={pending}
                  onPointerDown={startDrag(handle.id)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                />
              ))}
            </div>
          </div>
        </div>

        {failed && (
          <div role="alert" className="nf-crop-error">
            <WarningCircleIcon className="h-4 w-4 shrink-0" aria-hidden />
            <span>{t("imageTools.cropFailed")}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending || !attempt}
              onClick={() => {
                if (attempt) void runConfirm(attempt);
              }}
            >
              {t("imageTools.retry")}
            </Button>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={requestClose}>
            {t("imageTools.cancel")}
          </Button>
          <Button
            type="button"
            disabled={pending}
            aria-busy={pending}
            onClick={() => void runConfirm(clampCropRect(crop))}
          >
            {pending ? (
              <>
                <SpinnerGapIcon className="nf-crop-spinner" aria-hidden />
                {t("imageTools.processing")}
              </>
            ) : (
              t("imageTools.apply")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
