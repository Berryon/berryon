import {
  CheckIcon,
  FrameCornersIcon,
  ImageIcon,
  LightningIcon,
  XIcon,
} from "@phosphor-icons/react";
import { quoteExpandMicroUsd } from "@repo/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLImageShape, type TLShapeId, useEditor } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ImageMeta } from "@/lib/image-assets";
import { shouldDeferImageToolKey } from "@/lib/interaction-keys";
import { cn } from "@/lib/utils";
import {
  buildExpandGeometry,
  EXPAND_RATIO_OPTIONS,
  EXPAND_SCALE_OPTIONS,
  type ExpandGeometry,
  type ExpandRatioPreset,
  type ExpandScale,
  getExpandPreviewRects,
  getSourceDimensions,
  isExpandGeometryTooLarge,
  isNoopExpandGeometry,
  pageRectToScreen,
} from "./image-expand-utils";
import { PendingActionLabel } from "./pending-action-label";
import { useCanvasCost } from "./use-canvas-cost";
import { useSubmitImageExpand } from "./use-toolbar-expand";

interface ImageExpandOverlayProps {
  projectId: string;
  shapeId: TLShapeId;
  onClose: (options?: { restoreView?: boolean }) => void;
}

interface ScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ExpandOverlayState {
  shape: TLImageShape;
  imageData: string;
  geometry: ExpandGeometry;
  target: ScreenRect;
  source: ScreenRect;
}

const PANEL_WIDTH = 360;
const PANEL_ESTIMATED_HEIGHT = 640;
const PANEL_GAP = 24;
const GRID_CELLS = ["tl", "tc", "tr", "ml", "mc", "mr", "bl", "bc", "br"];

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getShapeImageData(editor: ReturnType<typeof useEditor>, shape: TLImageShape) {
  const asset = shape.props.assetId ? editor.getAsset(shape.props.assetId) : null;
  return asset?.type === "image" ? asset.props.src || null : null;
}

function getOverlayState(
  editor: ReturnType<typeof useEditor>,
  shapeId: TLShapeId,
  ratio: ExpandRatioPreset,
  scale: ExpandScale,
): ExpandOverlayState | null {
  const shape = editor.getShape(shapeId);
  if (shape?.type !== "image") return null;
  const imageShape = shape as TLImageShape;
  const imageData = getShapeImageData(editor, imageShape);
  const source = getSourceDimensions(editor, imageShape, imageShape.meta as ImageMeta | null);
  const bounds = editor.getShapePageBounds(shapeId);
  if (!imageData || !source || !bounds) return null;

  const geometry = buildExpandGeometry(source, ratio, scale);
  const preview = getExpandPreviewRects(
    { x: bounds.x, y: bounds.y, w: bounds.w, h: bounds.h },
    geometry,
  );

  return {
    shape: imageShape,
    imageData,
    geometry,
    target: pageRectToScreen(editor, preview.target),
    source: pageRectToScreen(editor, preview.source),
  };
}

function getPanelPosition(target: ScreenRect) {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const rightSide = target.x + target.w + PANEL_GAP;
  const leftSide = target.x - PANEL_WIDTH - PANEL_GAP;
  const hasRightSpace = rightSide + PANEL_WIDTH + 16 <= viewportWidth;
  const left = hasRightSpace ? rightSide : Math.max(16, leftSide);
  const maxTop = Math.max(16, viewportHeight - PANEL_ESTIMATED_HEIGHT - 16);
  return {
    left: clamp(left, 16, viewportWidth - PANEL_WIDTH - 16),
    top: clamp(target.y - 24, 16, maxTop),
  };
}

function getRatioLabel(ratio: ExpandRatioPreset, t: ReturnType<typeof useTranslation>["t"]) {
  return ratio === "original" ? t("floatingToolbar.expandOriginalRatio") : ratio;
}

function getScaleLabel(scale: ExpandScale) {
  return `${Number(scale).toLocaleString("en-US", { maximumFractionDigits: 2 })}x`;
}

function getInitialRatio(editor: ReturnType<typeof useEditor>, shapeId: TLShapeId) {
  const shape = editor.getShape(shapeId);
  if (shape?.type !== "image") return "1:1";
  const source = getSourceDimensions(editor, shape as TLImageShape, shape.meta as ImageMeta | null);
  if (!source) return "1:1";
  const ratio = source.width / source.height;
  if (ratio < 0.72) return "3:4";
  if (ratio < 0.95) return "9:16";
  if (ratio < 1.08) return "4:5";
  if (ratio < 1.42) return "16:9";
  return "4:3";
}

function RatioGlyph({ ratio }: { ratio: ExpandRatioPreset }) {
  if (ratio === "original") {
    return <FrameCornersIcon className="h-4 w-4" />;
  }
  const [w, h] = ratio.split(":").map(Number);
  const normalized = w / h;
  const width = normalized >= 1 ? 22 : Math.max(10, 22 * normalized);
  const height = normalized >= 1 ? Math.max(10, 22 / normalized) : 22;
  return <span className="rounded-[3px] border border-current" style={{ width, height }} />;
}

export function ImageExpandOverlay({ projectId, shapeId, onClose }: ImageExpandOverlayProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const quoteCost = useCanvasCost();
  const [scale, setScale] = useState<ExpandScale>("1");
  const [ratio, setRatio] = useState<ExpandRatioPreset>(() => getInitialRatio(editor, shapeId));
  const [overlayState, setOverlayState] = useState<ExpandOverlayState | null>(() =>
    getOverlayState(editor, shapeId, ratio, scale),
  );
  const quoted =
    overlayState &&
    quoteCost(
      () =>
        quoteExpandMicroUsd({
          targetWidth: overlayState.geometry.targetWidth,
          targetHeight: overlayState.geometry.targetHeight,
        }).microUsd,
    );
  const cost = quoted?.cost;
  const { submitExpand, isSubmitting } = useSubmitImageExpand({ editor, t });

  const refreshOverlay = useCallback(() => {
    const next = getOverlayState(editor, shapeId, ratio, scale);
    setOverlayState(next);
    if (!next) onClose();
  }, [editor, onClose, ratio, scale, shapeId]);

  useEffect(() => {
    refreshOverlay();
    const dispose = editor.store.listen(refreshOverlay);
    window.addEventListener("resize", refreshOverlay);
    return () => {
      dispose();
      window.removeEventListener("resize", refreshOverlay);
    };
  }, [editor, refreshOverlay]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (shouldDeferImageToolKey(event)) return;
      if (event.key === "Escape" && !isSubmitting) {
        onClose({ restoreView: true });
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onClose]);

  const issue = useMemo(() => {
    if (!overlayState) return null;
    if (isExpandGeometryTooLarge(overlayState.geometry)) {
      const megapixels =
        (overlayState.geometry.targetWidth * overlayState.geometry.targetHeight) / 1_000_000;
      return t("floatingToolbar.expandDisabledReason", {
        megapixels: megapixels.toFixed(1),
        limit: "17",
      });
    }
    if (isNoopExpandGeometry(overlayState.geometry)) {
      return t("floatingToolbar.expandNoopReason");
    }
    return null;
  }, [overlayState, t]);

  if (!overlayState) return null;

  const { target, source, geometry } = overlayState;
  const panel = getPanelPosition(target);
  const canGenerate = !issue && !isSubmitting;
  const sourceInset = {
    left: Math.max(0, source.x - target.x),
    top: Math.max(0, source.y - target.y),
    right: Math.max(0, target.x + target.w - source.x - source.w),
    bottom: Math.max(0, target.y + target.h - source.y - source.h),
  };

  const handleGenerate = async () => {
    if (!canGenerate) {
      if (issue) toast.error(issue);
      return;
    }
    const success = await submitExpand({
      approvedMicroUsd: quoted?.approvedMicroUsd,
      projectId,
      imageData: overlayState.imageData,
      shape: overlayState.shape,
      geometry,
    });
    if (success) onClose({ restoreView: false });
  };

  return (
    <div
      className="pointer-events-none fixed inset-0 z-80 overflow-hidden"
      onWheel={(event) => {
        if (Math.abs(event.deltaX) > 0) event.preventDefault();
      }}
    >
      <div
        className="absolute overflow-hidden rounded-xl border-2 border-blue-500 shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
        style={{ left: target.x, top: target.y, width: target.w, height: target.h }}
      >
        {sourceInset.top > 0 ? (
          <div
            className="absolute left-0 right-0 top-0 bg-blue-500/8"
            style={{ height: sourceInset.top }}
          />
        ) : null}
        {sourceInset.bottom > 0 ? (
          <div
            className="absolute bottom-0 left-0 right-0 bg-blue-500/8"
            style={{ height: sourceInset.bottom }}
          />
        ) : null}
        {sourceInset.left > 0 ? (
          <div
            className="absolute bg-blue-500/8"
            style={{
              left: 0,
              top: sourceInset.top,
              width: sourceInset.left,
              height: Math.max(0, target.h - sourceInset.top - sourceInset.bottom),
            }}
          />
        ) : null}
        {sourceInset.right > 0 ? (
          <div
            className="absolute bg-blue-500/8"
            style={{
              right: 0,
              top: sourceInset.top,
              width: sourceInset.right,
              height: Math.max(0, target.h - sourceInset.top - sourceInset.bottom),
            }}
          />
        ) : null}
        <div className="absolute inset-0 rounded-[10px] border border-dashed border-blue-400/90" />
        <div className="absolute inset-0 grid grid-cols-3 grid-rows-3">
          {GRID_CELLS.map((cell) => (
            <div key={cell} className="border border-blue-300/[0.28]" />
          ))}
        </div>
      </div>

      <div
        className="absolute rounded-xl border border-blue-300/80"
        style={{ left: source.x, top: source.y, width: source.w, height: source.h }}
      />

      <div
        className="absolute flex items-center gap-2 rounded-full bg-background/85 px-2.5 py-1.5 text-sm font-medium text-blue-300 shadow-[0_10px_28px_rgba(0,0,0,0.26)] backdrop-blur-md"
        style={{ left: target.x, top: Math.max(12, target.y - 38) }}
      >
        <ImageIcon className="h-4 w-4" />
        <span>{t("floatingToolbar.expandPreviewSize")}</span>
        <span>
          {geometry.targetWidth} × {geometry.targetHeight}
        </span>
      </div>

      <div
        className="pointer-events-auto absolute max-h-[calc(100vh-32px)] w-[360px] overflow-y-auto overscroll-contain rounded-2xl border border-border/85 bg-popover/95 p-5 text-popover-foreground shadow-[0_28px_80px_rgba(0,0,0,0.42)] backdrop-blur-xl"
        style={{ left: panel.left, top: panel.top }}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold">{t("floatingToolbar.expand")}</h2>
          <button
            type="button"
            onClick={() => onClose({ restoreView: true })}
            disabled={isSubmitting}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
            aria-label={t("floatingToolbar.expandCancel")}
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-2 text-sm font-medium text-muted-foreground">
          {t("floatingToolbar.expandScale")}
        </div>
        <Select value={scale} onValueChange={(value) => setScale(value as ExpandScale)}>
          <SelectTrigger className="h-12 rounded-xl border-border/70 bg-background">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="z-220">
            {EXPAND_SCALE_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {getScaleLabel(option)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="mt-5 flex items-center gap-4">
          <div className="w-20 text-sm font-medium text-muted-foreground">
            {t("floatingToolbar.expandPreset")}
          </div>
          <Select value="general">
            <SelectTrigger className="h-11 flex-1 rounded-xl border-border/70 bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="z-220">
              <SelectItem value="general">{t("floatingToolbar.expandPresetGeneral")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="mt-4 space-y-1">
          {EXPAND_RATIO_OPTIONS.map((option) => {
            const selected = ratio === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => setRatio(option)}
                disabled={isSubmitting}
                className={cn(
                  "grid h-10 w-full grid-cols-[24px_40px_1fr] items-center rounded-xl px-2 text-left text-sm transition-colors",
                  selected ? "bg-accent text-foreground" : "text-foreground hover:bg-accent/70",
                )}
              >
                <span className="flex justify-center">
                  {selected ? <CheckIcon className="h-4 w-4" /> : null}
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <RatioGlyph ratio={option} />
                </span>
                <span className="text-[15px] font-medium">{getRatioLabel(option, t)}</span>
              </button>
            );
          })}
        </div>

        {issue ? <p className="mt-3 text-xs text-muted-foreground">{issue}</p> : null}

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onClose({ restoreView: true })}
            disabled={isSubmitting}
            className="inline-flex h-12 items-center justify-center rounded-xl border border-border bg-background text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-50"
          >
            {t("floatingToolbar.expandCancel")}
          </button>
          <button
            type="button"
            onClick={handleGenerate}
            aria-busy={isSubmitting}
            disabled={!canGenerate}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {isSubmitting ? <BerryOrbit /> : <LightningIcon className="h-4 w-4" weight="fill" />}
            <PendingActionLabel
              pending={isSubmitting}
              label={t("floatingToolbar.expandGenerate")}
              pendingLabel={t("floatingToolbar.expandGenerating")}
            />
            {cost && (
              <span className={isSubmitting ? "invisible" : "text-primary-foreground/70"}>
                {cost}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
