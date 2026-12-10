import {
  ArrowCounterClockwiseIcon,
  ArrowRightIcon,
  EraserIcon,
  ImageIcon,
  LightningIcon,
  PaintBrushIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { quoteNanoBanana3InpaintMicroUsd } from "@repo/shared";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLImageShape, useEditor } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { env } from "@/env";
import { useCostLabel } from "@/lib/billing-display";
import { cn } from "@/lib/utils";
import { type AnnotationScreenBounds, getEditingViewport } from "./annotation-edit-overlay-layout";
import { normalizeImagePoint } from "./annotation-edit-utils";
import { DEFAULT_INPAINT_REMOVAL_PROMPT } from "./floating-action-bar-utils";
import { PendingActionLabel } from "./pending-action-label";
import { uploadReferenceImageFile } from "./reference-image-upload";
import {
  hasPaintedMaskStrokes,
  renderMaskStrokesToContext,
  renderMaskStrokesToPngBlob,
  type StudioMaskStroke,
} from "./studio-mask-utils";
import { useStudioTaskSubmission } from "./use-studio-task-submission";

interface StudioMaskTabProps {
  projectId: string;
  sourceShape: TLImageShape;
  originalImageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  screenBounds: AnnotationScreenBounds;
  onClose: (options?: { restoreView?: boolean }) => void;
}

const MIN_BRUSH_NORMALIZED = 0.01;
const MAX_BRUSH_NORMALIZED = 0.25;
const DEFAULT_BRUSH_NORMALIZED = 0.06;

interface ExtraReference {
  id: string;
  url: string;
  name: string;
}

export function StudioMaskTab({
  projectId,
  sourceShape,
  originalImageUrl,
  naturalWidth,
  naturalHeight,
  screenBounds,
  onClose,
}: StudioMaskTabProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const { submitStudioInpaint, isSubmitting } = useStudioTaskSubmission(editor);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeStrokeRef = useRef<StudioMaskStroke | null>(null);

  const [strokes, setStrokes] = useState<StudioMaskStroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<StudioMaskStroke | null>(null);
  const [brushMode, setBrushMode] = useState<"paint" | "erase">("paint");
  const [brushSizeNormalized, setBrushSizeNormalized] = useState(DEFAULT_BRUSH_NORMALIZED);
  const [prompt, setPrompt] = useState("");
  const [extraRefs, setExtraRefs] = useState<ExtraReference[]>([]);
  const [uploadingRef, setUploadingRef] = useState(false);

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = Math.max(1, Math.round(screenBounds.w));
    const height = Math.max(1, Math.round(screenBounds.h));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const allStrokes = activeStroke ? [...strokes, activeStroke] : strokes;
    renderMaskStrokesToContext(ctx, allStrokes, width, height, "preview");
  }, [activeStroke, screenBounds.h, screenBounds.w, strokes]);

  useLayoutEffect(() => {
    redrawCanvas();
  }, [redrawCanvas]);

  const undoStroke = useCallback(() => {
    if (isSubmitting) return;
    setStrokes((prev) => prev.slice(0, -1));
  }, [isSubmitting]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA") return;
      if (event.key === "[") {
        event.preventDefault();
        setBrushSizeNormalized((s) =>
          Math.max(MIN_BRUSH_NORMALIZED, Number((s - 0.015).toFixed(3))),
        );
      } else if (event.key === "]") {
        event.preventDefault();
        setBrushSizeNormalized((s) =>
          Math.min(MAX_BRUSH_NORMALIZED, Number((s + 0.015).toFixed(3))),
        );
      } else if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "z" &&
        !event.shiftKey
      ) {
        event.preventDefault();
        event.stopPropagation();
        undoStroke();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [undoStroke]);

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (isSubmitting || event.button !== 0) return;
    event.preventDefault();
    const point = normalizeImagePoint({ x: event.clientX, y: event.clientY }, screenBounds);
    const stroke: StudioMaskStroke = {
      mode: brushMode,
      sizeNormalized: brushSizeNormalized,
      points: [point],
    };
    activeStrokeRef.current = stroke;
    setActiveStroke(stroke);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const current = activeStrokeRef.current;
    if (!current) return;
    const point = normalizeImagePoint({ x: event.clientX, y: event.clientY }, screenBounds);
    const prev = current.points.at(-1);
    if (
      prev &&
      Math.hypot((point.x - prev.x) * screenBounds.w, (point.y - prev.y) * screenBounds.h) < 1.5
    ) {
      return;
    }
    const updated: StudioMaskStroke = { ...current, points: [...current.points, point] };
    activeStrokeRef.current = updated;
    setActiveStroke(updated);
  };

  const finishStroke = () => {
    const current = activeStrokeRef.current;
    if (!current) return;
    activeStrokeRef.current = null;
    setActiveStroke(null);
    setStrokes((prev) => [...prev, current]);
  };

  const handleUploadReference = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || uploadingRef) return;
    setUploadingRef(true);
    try {
      const uploaded = await uploadReferenceImageFile({ projectId, file });
      setExtraRefs((prev) => [
        ...prev.slice(0, 12),
        { id: crypto.randomUUID(), url: uploaded.r2Url, name: file.name },
      ]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("studio.mask.failed"));
    } finally {
      setUploadingRef(false);
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    if (!hasPaintedMaskStrokes(strokes)) {
      toast.error(t("studio.mask.missingMask"));
      return;
    }
    try {
      const maskBlob = await renderMaskStrokesToPngBlob(strokes, naturalWidth, naturalHeight);
      if (!maskBlob) {
        toast.error(t("studio.mask.missingMask"));
        return;
      }
      const trimmed = prompt.trim();
      const submitted = await submitStudioInpaint({
        projectId,
        sourceShape,
        originalImageUrl,
        maskBlob,
        prompt: trimmed || DEFAULT_INPAINT_REMOVAL_PROMPT,
        displayPrompt: trimmed || t("studio.mask.submitRemove"),
        referenceImages: extraRefs.map((item) => item.url),
      });
      if (submitted) onClose({ restoreView: false });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("studio.mask.failed"));
    }
  };

  const microUsd = useMemo(
    () =>
      quoteNanoBanana3InpaintMicroUsd({
        inputWidth: naturalWidth,
        inputHeight: naturalHeight,
        extraReferenceCount: extraRefs.length,
      }).microUsd,
    [extraRefs.length, naturalHeight, naturalWidth],
  );
  const viewport = getEditingViewport(editor);
  const hasMask = hasPaintedMaskStrokes(strokes);
  const showCost = !env.VITE_SELF_HOST_MODE;

  return (
    <>
      <div
        className="pointer-events-auto absolute touch-none overflow-hidden rounded-xl border border-border/80 shadow-[0_24px_70px_rgba(0,0,0,0.45)]"
        style={{
          left: screenBounds.x,
          top: screenBounds.y,
          width: screenBounds.w,
          height: screenBounds.h,
        }}
      >
        <canvas
          ref={canvasRef}
          data-studio-mask-canvas
          className="h-full w-full cursor-crosshair touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
      </div>

      {/* Left floating brush toolbar */}
      <div
        className="pointer-events-auto absolute top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-2 rounded-2xl border border-border/80 bg-popover/95 p-2 shadow-lg backdrop-blur-xl"
        style={{ left: Math.max(viewport.x + 12, screenBounds.x - 68) }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-pressed={brushMode === "paint"}
          title={t("studio.mask.paint")}
          onClick={() => setBrushMode("paint")}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
            brushMode === "paint"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          <PaintBrushIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-pressed={brushMode === "erase"}
          title={t("studio.mask.erase")}
          onClick={() => setBrushMode("erase")}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
            brushMode === "erase"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          <EraserIcon className="h-4 w-4" />
        </button>
        <div className="h-px w-6 bg-border" />
        <label className="flex flex-col items-center gap-1" title={t("studio.mask.brushSize")}>
          <span className="sr-only">{t("studio.mask.brushSize")}</span>
          <input
            type="range"
            min={MIN_BRUSH_NORMALIZED}
            max={MAX_BRUSH_NORMALIZED}
            step={0.005}
            value={brushSizeNormalized}
            onChange={(event) => setBrushSizeNormalized(Number(event.target.value))}
            className="h-20 w-2 cursor-pointer appearance-none rounded-full bg-muted accent-primary [writing-mode:vertical-lr] [direction:rtl]"
          />
          <span className="text-[10px] tabular-nums text-muted-foreground">
            {Math.round(brushSizeNormalized * 100)}%
          </span>
        </label>
        <div className="h-px w-6 bg-border" />
        <button
          type="button"
          disabled={strokes.length === 0 || isSubmitting}
          title={t("studio.mask.undo")}
          onClick={undoStroke}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
        >
          <ArrowCounterClockwiseIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={strokes.length === 0 || isSubmitting}
          title={t("studio.mask.clear")}
          onClick={() => setStrokes([])}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
        >
          <TrashIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Bottom Studio mask bar */}
      <div
        className="pointer-events-auto absolute bottom-6 -translate-x-1/2 rounded-2xl border border-border/80 bg-popover/95 p-2.5 shadow-[0_18px_48px_rgba(0,0,0,0.42)] backdrop-blur-xl"
        style={{
          left: viewport.x + viewport.w / 2,
          width: Math.min(640, viewport.w - 24),
        }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {extraRefs.length > 0 ? (
          <div className="mb-2 flex flex-wrap items-center gap-1.5 px-1">
            {extraRefs.map((ref) => (
              <div
                key={ref.id}
                className="group relative h-10 w-10 overflow-hidden rounded-lg border border-border/80"
              >
                <CdnImage src={ref.url} alt={ref.name} className="h-full w-full object-cover" />
                <button
                  type="button"
                  aria-label={t("studio.mask.removeReference")}
                  onClick={() => setExtraRefs((prev) => prev.filter((item) => item.id !== ref.id))}
                  className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-background/85 text-foreground opacity-90 hover:bg-background"
                >
                  <XIcon className="h-2.5 w-2.5" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(event) => void handleUploadReference(event)}
          />
          <button
            type="button"
            disabled={uploadingRef || isSubmitting || extraRefs.length >= 13}
            title={t("studio.mask.addReference")}
            onClick={() => fileInputRef.current?.click()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/80 bg-muted/60 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
          >
            {uploadingRef ? <BerryOrbit className="size-4" /> : <ImageIcon className="h-4 w-4" />}
          </button>

          <input
            type="text"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                void handleSubmit();
              }
            }}
            placeholder={t("studio.mask.promptPlaceholder")}
            className="h-9 flex-1 rounded-full border border-border/70 bg-muted/60 px-3.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
          />

          <button
            type="button"
            disabled={!hasMask || isSubmitting}
            aria-busy={isSubmitting}
            onClick={() => void handleSubmit()}
            className="flex h-9 shrink-0 items-center gap-2 rounded-full bg-primary px-4 text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
          >
            {isSubmitting ? (
              <BerryOrbit className="size-3.5" />
            ) : showCost ? (
              <LightningIcon className="h-3.5 w-3.5 text-yellow-400" weight="fill" />
            ) : null}
            {showCost ? (
              <span className="text-xs font-medium tabular-nums">{costLabel(microUsd)}</span>
            ) : null}
            <span className="text-sm font-semibold">
              <PendingActionLabel
                pending={isSubmitting}
                label={prompt.trim() ? t("studio.mask.submit") : t("studio.mask.submitRemove")}
                pendingLabel={t("studio.mask.submitting")}
              />
            </span>
            <ArrowRightIcon className={cn("size-4", isSubmitting && "invisible")} />
          </button>
        </div>
        <p className="mt-1.5 px-1 text-[11px] text-muted-foreground">
          {t("studio.mask.emptyHint")}
        </p>
      </div>
    </>
  );
}
