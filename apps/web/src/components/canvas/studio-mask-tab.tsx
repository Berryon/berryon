import {
  ArrowCounterClockwiseIcon,
  EraserIcon,
  ImageIcon,
  PaintBrushIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { quoteNanoBanana3InpaintMicroUsd } from "@repo/shared";
import {
  type MutableRefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLImageShape, useEditor } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { env } from "@/env";
import { useCostLabel } from "@/lib/billing-display";
import { isComposingKey } from "@/lib/ime-keyboard";
import { cn } from "@/lib/utils";
import { type AnnotationScreenBounds, getEditingViewport } from "./annotation-edit-overlay-layout";
import { normalizeImagePoint } from "./annotation-edit-utils";
import { DEFAULT_INPAINT_REMOVAL_PROMPT } from "./floating-action-bar-utils";
import { uploadReferenceImageFile } from "./reference-image-upload";
import {
  hasPaintedMaskStrokes,
  mapDisplayStrokesToAsset,
  renderMaskStrokesToContext,
  renderMaskStrokesToPngBlob,
  type StudioImageCrop,
  type StudioMaskStroke,
} from "./studio-mask-utils";
import {
  isEditableKeyboardTarget,
  StudioBottomBar,
  StudioCapabilityNotice,
  StudioSubmitButton,
  StudioToolRail,
} from "./studio-shared-ui";
import { useStudioTaskSubmission } from "./use-studio-task-submission";

interface StudioMaskTabProps {
  isActive: boolean;
  projectId: string;
  sourceShape: TLImageShape;
  originalImageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  crop: StudioImageCrop;
  aspectRatioValid: boolean;
  isDownscaledTo2k: boolean;
  clampedDimensions: { width: number; height: number };
  screenBounds: AnnotationScreenBounds;
  undoRef: MutableRefObject<(() => void) | null>;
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
  isActive,
  projectId,
  sourceShape,
  originalImageUrl,
  naturalWidth,
  naturalHeight,
  crop,
  aspectRatioValid,
  isDownscaledTo2k,
  clampedDimensions,
  screenBounds,
  undoRef,
  onClose,
}: StudioMaskTabProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const { submitStudioInpaint, isSubmitting } = useStudioTaskSubmission(editor);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeStrokeRef = useRef<StudioMaskStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const [strokes, setStrokes] = useState<StudioMaskStroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<StudioMaskStroke | null>(null);
  const [brushMode, setBrushMode] = useState<"paint" | "erase">("paint");
  const [brushSizeNormalized, setBrushSizeNormalized] = useState(DEFAULT_BRUSH_NORMALIZED);
  const [prompt, setPrompt] = useState("");
  const [extraRefs, setExtraRefs] = useState<ExtraReference[]>([]);
  const [uploadingRef, setUploadingRef] = useState(false);

  const maskErrors = useMemo(
    () => ({
      encodeFailed: t("studio.mask.encodeFailed"),
      contextFailed: t("studio.mask.canvasContextFailed"),
    }),
    [t],
  );

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cssWidth = Math.max(1, Math.round(screenBounds.w));
    const cssHeight = Math.max(1, Math.round(screenBounds.h));
    const pixelWidth = Math.round(cssWidth * dpr);
    const pixelHeight = Math.round(cssHeight * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const allStrokes = activeStroke ? [...strokes, activeStroke] : strokes;
    renderMaskStrokesToContext(ctx, allStrokes, cssWidth, cssHeight, "preview");
  }, [activeStroke, screenBounds.h, screenBounds.w, strokes]);

  useLayoutEffect(() => {
    if (!isActive) return;
    redrawCanvas();
  }, [isActive, redrawCanvas]);

  const undoStroke = useCallback(() => {
    if (isSubmitting) return;
    setStrokes((prev) => prev.slice(0, -1));
  }, [isSubmitting]);

  useEffect(() => {
    undoRef.current = undoStroke;
    return () => {
      if (undoRef.current === undoStroke) undoRef.current = null;
    };
  }, [undoRef, undoStroke]);

  useEffect(() => {
    if (!isActive) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableKeyboardTarget(event.target)) return;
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
      }
    };
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [isActive]);

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isActive || !aspectRatioValid || isSubmitting || event.button !== 0) return;
    if (activePointerIdRef.current !== null) return;
    event.preventDefault();
    const point = normalizeImagePoint({ x: event.clientX, y: event.clientY }, screenBounds);
    const stroke: StudioMaskStroke = {
      mode: brushMode,
      sizeNormalized: brushSizeNormalized,
      points: [point],
    };
    activePointerIdRef.current = event.pointerId;
    activeStrokeRef.current = stroke;
    setActiveStroke(stroke);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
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

  const finishStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    const current = activeStrokeRef.current;
    activePointerIdRef.current = null;
    activeStrokeRef.current = null;
    setActiveStroke(null);
    if (current) setStrokes((prev) => [...prev, current]);
  };

  const cancelStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    activePointerIdRef.current = null;
    activeStrokeRef.current = null;
    setActiveStroke(null);
  };

  const handleUploadReference = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || uploadingRef || !aspectRatioValid) return;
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
    if (!aspectRatioValid || isSubmitting) return;
    if (!hasPaintedMaskStrokes(strokes)) {
      toast.error(t("studio.mask.missingMask"));
      return;
    }
    const snapshotStrokes = mapDisplayStrokesToAsset(strokes, crop, {
      width: naturalWidth,
      height: naturalHeight,
    });
    const trimmed = prompt.trim();
    const refUrls = extraRefs.map((item) => item.url);
    try {
      const submitted = await submitStudioInpaint({
        projectId,
        sourceShape,
        originalImageUrl,
        buildMask: async () => {
          const blob = await renderMaskStrokesToPngBlob(
            snapshotStrokes,
            naturalWidth,
            naturalHeight,
            maskErrors,
          );
          if (!blob) toast.error(t("studio.mask.missingMask"));
          return blob;
        },
        prompt: trimmed || DEFAULT_INPAINT_REMOVAL_PROMPT,
        displayPrompt: trimmed || t("studio.mask.submitRemove"),
        referenceImages: refUrls,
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
  const hasPainted = hasMask || Boolean(activeStroke);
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
          className={cn(
            "h-full w-full touch-none",
            aspectRatioValid ? "cursor-crosshair" : "cursor-not-allowed opacity-60",
          )}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={cancelStroke}
        />
      </div>

      <StudioToolRail
        viewport={viewport}
        screenBounds={screenBounds}
        offset={68}
        className="gap-2 p-2"
      >
        <button
          type="button"
          disabled={!aspectRatioValid}
          aria-pressed={brushMode === "paint"}
          title={t("studio.mask.paint")}
          onClick={() => setBrushMode("paint")}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg transition-colors disabled:opacity-35",
            brushMode === "paint"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          <PaintBrushIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={!aspectRatioValid}
          aria-pressed={brushMode === "erase"}
          title={t("studio.mask.erase")}
          onClick={() => setBrushMode("erase")}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg transition-colors disabled:opacity-35",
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
            disabled={!aspectRatioValid}
            min={MIN_BRUSH_NORMALIZED}
            max={MAX_BRUSH_NORMALIZED}
            step={0.005}
            value={brushSizeNormalized}
            onChange={(event) => setBrushSizeNormalized(Number(event.target.value))}
            className="h-20 w-2 cursor-pointer appearance-none rounded-full bg-muted accent-primary [writing-mode:vertical-lr] [direction:rtl] disabled:opacity-35"
          />
          <span className="text-[10px] tabular-nums text-muted-foreground">
            {Math.round(brushSizeNormalized * 100)}%
          </span>
        </label>
        <div className="h-px w-6 bg-border" />
        <button
          type="button"
          disabled={strokes.length === 0 || isSubmitting || !aspectRatioValid}
          title={t("studio.mask.undo")}
          onClick={undoStroke}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
        >
          <ArrowCounterClockwiseIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={strokes.length === 0 || isSubmitting || !aspectRatioValid}
          title={t("studio.mask.clear")}
          onClick={() => setStrokes([])}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
        >
          <TrashIcon className="h-4 w-4" />
        </button>
      </StudioToolRail>

      <StudioBottomBar viewport={viewport}>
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
            disabled={!aspectRatioValid || uploadingRef || isSubmitting || extraRefs.length >= 13}
            title={t("studio.mask.addReference")}
            onClick={() => fileInputRef.current?.click()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/80 bg-muted/60 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
          >
            {uploadingRef ? <BerryOrbit className="size-4" /> : <ImageIcon className="h-4 w-4" />}
          </button>

          <input
            type="text"
            disabled={!aspectRatioValid}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Enter" && !isComposingKey(event.nativeEvent)) {
                void handleSubmit();
              }
            }}
            placeholder={t("studio.mask.promptPlaceholder")}
            className="h-9 min-w-0 flex-1 rounded-full border border-border/70 bg-muted/60 px-3.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary disabled:opacity-50"
          />

          {aspectRatioValid && isDownscaledTo2k ? (
            <StudioCapabilityNotice
              aspectRatioValid={aspectRatioValid}
              isDownscaledTo2k={isDownscaledTo2k}
              clampedDimensions={clampedDimensions}
            />
          ) : null}

          <StudioSubmitButton
            disabled={!aspectRatioValid || !hasMask || isSubmitting}
            isSubmitting={isSubmitting}
            showCost={showCost}
            costText={costLabel(microUsd)}
            label={prompt.trim() ? t("studio.mask.submit") : t("studio.mask.submitRemove")}
            pendingLabel={t("studio.mask.submitting")}
            onClick={() => void handleSubmit()}
          />
        </div>

        {!aspectRatioValid ? (
          <div className="mt-1.5 px-1">
            <StudioCapabilityNotice
              aspectRatioValid={false}
              isDownscaledTo2k={false}
              clampedDimensions={clampedDimensions}
            />
          </div>
        ) : !hasPainted ? (
          <p data-studio-mask-empty-hint className="mt-1.5 px-1 text-[11px] text-muted-foreground">
            {t("studio.mask.emptyHint")}
          </p>
        ) : null}
      </StudioBottomBar>
    </>
  );
}
