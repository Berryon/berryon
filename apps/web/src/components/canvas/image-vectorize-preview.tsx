import { ArrowsLeftRightIcon } from "@phosphor-icons/react";
import {
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { usePointerDrag } from "@/hooks/use-pointer-drag";
import { formatCompressBytes } from "@/lib/image-compress";
import { isComposingKey } from "@/lib/ime-keyboard";
import type { InkvecProgress } from "@/lib/svg/inkvec.worker";
import { cn } from "@/lib/utils";

type View = "compare" | "vector" | "original";
type Backdrop = "dark" | "checkerboard" | "light";
type StageSize = { width: number; height: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function isPrimaryMainPointer(event: ReactPointerEvent<HTMLElement>): boolean {
  return (event.button ?? 0) === 0 && (!event.pointerType || event.isPrimary);
}

function parseSvgSize(svgText?: string): StageSize | null {
  if (!svgText) return null;
  const open = svgText.match(/<svg\b([^>]*)>/i)?.[1];
  if (!open) return null;
  const vb = open.match(/\bviewBox\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  if (vb) {
    const nums = (vb[1] ?? vb[2] ?? "")
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (
      nums.length === 4 &&
      nums[2] > 0 &&
      nums[3] > 0 &&
      Number.isFinite(nums[2]) &&
      Number.isFinite(nums[3])
    ) {
      return { width: nums[2], height: nums[3] };
    }
  }
  const w = open.match(/\bwidth\s*=\s*(?:"([0-9.]+)(?:px)?"|'([0-9.]+)(?:px)?')/i);
  const h = open.match(/\bheight\s*=\s*(?:"([0-9.]+)(?:px)?"|'([0-9.]+)(?:px)?')/i);
  const width = w ? Number(w[1] ?? w[2]) : Number.NaN;
  const height = h ? Number(h[1] ?? h[2]) : Number.NaN;
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
    ? { width, height }
    : null;
}

export function VectorizeChoices<T extends string | number>({
  label,
  values,
  selected,
  onChange,
  display,
}: {
  label: string;
  values: readonly T[];
  selected: T;
  onChange: (value: T) => void;
  display: (value: T) => string;
}) {
  return (
    <fieldset className="flex min-w-0 flex-wrap gap-0.5 rounded-xl bg-muted/60 p-1">
      <legend className="sr-only">{label}</legend>
      {values.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === selected}
          className={cn(
            "h-7 grow rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
            value === selected
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
          onClick={() => onChange(value)}
        >
          {display(value)}
        </button>
      ))}
    </fieldset>
  );
}

export function ImageVectorizePreview({
  url,
  svgText,
  naturalSize,
  progress,
  transparentBackground,
}: {
  url: string;
  svgText?: string;
  naturalSize?: StageSize;
  progress: InkvecProgress | null;
  transparentBackground: boolean;
}) {
  const { t } = useTranslation("canvas");
  const [view, setView] = useState<View>("compare");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  const [manualBackdrop, setManualBackdrop] = useState<Backdrop | null>(null);
  const [splitPercent, setSplitPercent] = useState(50);
  const [loadedSize, setLoadedSize] = useState<{
    url: string;
    width: number;
    height: number;
  } | null>(null);
  const stageRef = useRef<HTMLElement>(null);

  const backdrop: Backdrop = manualBackdrop ?? (transparentBackground ? "checkerboard" : "dark");
  const vectorUrl = useMemo(
    () => (svgText ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}` : null),
    [svgText],
  );
  const imageSize = useMemo(
    () =>
      (loadedSize?.url === url ? { width: loadedSize.width, height: loadedSize.height } : null) ??
      naturalSize ??
      parseSvgSize(svgText),
    [loadedSize, url, naturalSize, svgText],
  );
  const split = view === "compare" && !!vectorUrl;
  const sizeKey = imageSize ? `${imageSize.width}x${imageSize.height}` : "stage";
  const startSplitDrag = usePointerDrag(`vectorize-split:${url}:${split}:${zoom}`);
  const startPanDrag = usePointerDrag(`vectorize-pan:${url}:${view}:${zoom}:${sizeKey}`);

  const contentTransform =
    pan.x === 0 && pan.y === 0
      ? `scale(${zoom})`
      : `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`;

  const clampPan = useCallback(
    (x: number, y: number, nextZoom: number) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0 || nextZoom <= 1) {
        return { x: 0, y: 0 };
      }
      const base = imageSize ?? { width: rect.width, height: rect.height };
      const fit = Math.min(rect.width / base.width, rect.height / base.height);
      const maxX = Math.max(0, (base.width * fit * nextZoom - rect.width) / 2);
      const maxY = Math.max(0, (base.height * fit * nextZoom - rect.height) / 2);
      return { x: clamp(x, -maxX, maxX), y: clamp(y, -maxY, maxY) };
    },
    [imageSize],
  );

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;
  const clampPanRef = useRef(clampPan);
  clampPanRef.current = clampPan;

  // Re-clamp pan whenever zoom, fitted image size, or viewport stage dimensions change.
  useEffect(() => {
    const syncPanBounds = () => {
      setPan((prev) => {
        const next = clampPan(prev.x, prev.y, zoom);
        return next.x === prev.x && next.y === prev.y ? prev : next;
      });
    };
    syncPanBounds();
    const el = stageRef.current;
    const observer =
      typeof ResizeObserver !== "undefined" && el ? new ResizeObserver(syncPanBounds) : null;
    if (el) observer?.observe(el);
    window.addEventListener("resize", syncPanBounds);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", syncPanBounds);
    };
  }, [zoom, clampPan]);

  const handleZoomChange = (nextZoom: number) => {
    setZoom(nextZoom);
    setPanning(false);
    setPan(nextZoom <= 1 ? { x: 0, y: 0 } : clampPan(pan.x, pan.y, nextZoom));
  };

  const updateSplitAtClientX = (clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    setSplitPercent(clamp(((clientX - rect.left) / rect.width) * 100, 0, 100));
  };

  const handleSplitPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!isPrimaryMainPointer(event)) return;
    event.stopPropagation();
    updateSplitAtClientX(event.clientX);
    startSplitDrag(event, {
      move: (moveEvent) => updateSplitAtClientX(moveEvent.clientX),
    });
  };

  const handleSplitKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (isComposingKey(event.nativeEvent)) return;
    const step = event.shiftKey ? 10 : 5;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      setSplitPercent((v) => clamp(v - step, 0, 100));
    } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      setSplitPercent((v) => clamp(v + step, 0, 100));
    } else if (event.key === "Home") {
      event.preventDefault();
      event.stopPropagation();
      setSplitPercent(0);
    } else if (event.key === "End") {
      event.preventDefault();
      event.stopPropagation();
      setSplitPercent(100);
    }
  };

  const handleStageKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (zoom <= 1 || event.target !== event.currentTarget || isComposingKey(event.nativeEvent)) {
      return;
    }
    const step = event.shiftKey ? 80 : 32;
    const moveBy: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    if (event.key in moveBy) {
      event.preventDefault();
      event.stopPropagation();
      const [dx, dy] = moveBy[event.key];
      setPan((prev) => clampPan(prev.x + dx, prev.y + dy, zoom));
    } else if (event.key === "Home" || event.key === "0") {
      event.preventDefault();
      event.stopPropagation();
      setPan({ x: 0, y: 0 });
    }
  };

  const handleStagePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (zoom <= 1 || !isPrimaryMainPointer(event)) {
      return;
    }
    const originX = event.clientX;
    const originY = event.clientY;
    const basePan = pan;
    const startZoom = zoom;
    setPanning(true);
    startPanDrag(event, {
      move: (moveEvent) => {
        if (zoomRef.current !== startZoom || zoomRef.current <= 1) return;
        setPan(
          clampPanRef.current(
            basePan.x + (moveEvent.clientX - originX),
            basePan.y + (moveEvent.clientY - originY),
            startZoom,
          ),
        );
      },
      finish: () => setPanning(false),
      cancel: () => {
        setPanning(false);
        const activeZoom = zoomRef.current;
        if (activeZoom <= 1) {
          setPan({ x: 0, y: 0 });
          return;
        }
        const restore = activeZoom === startZoom ? basePan : panRef.current;
        setPan(clampPanRef.current(restore.x, restore.y, activeZoom));
      },
    });
  };

  const checker =
    "linear-gradient(45deg, hsl(var(--background) / 0.14) 25%, transparent 25%, transparent 75%, hsl(var(--background) / 0.14) 75%)";
  const stageStyle =
    backdrop === "checkerboard"
      ? {
          backgroundImage: `${checker},${checker}`,
          backgroundSize: "20px 20px",
          backgroundPosition: "0 0, 10px 10px",
        }
      : undefined;

  return (
    <div className="min-w-0 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <VectorizeChoices<View>
          label={t("floatingToolbar.vectorizeView")}
          values={["compare", "vector", "original"]}
          selected={view}
          onChange={setView}
          display={(id) => t(`floatingToolbar.vectorize_${id}`)}
        />
        <VectorizeChoices<number>
          label={t("floatingToolbar.vectorizeZoom")}
          values={[1, 2, 4]}
          selected={zoom}
          onChange={handleZoomChange}
          display={(value) => t("floatingToolbar.vectorizeScale", { zoom: value })}
        />
        <VectorizeChoices<Backdrop>
          label={t("floatingToolbar.vectorizeBackdrop")}
          values={["dark", "checkerboard", "light"]}
          selected={backdrop}
          onChange={setManualBackdrop}
          display={(id) => t(`floatingToolbar.vectorize_${id}`)}
        />
      </div>
      <div className="relative overflow-hidden rounded-xl border border-border/70">
        <section
          ref={stageRef}
          data-testid="vectorize-preview-stage"
          data-backdrop={backdrop}
          tabIndex={zoom > 1 ? 0 : undefined}
          aria-label={t("floatingToolbar.vectorizeView")}
          onPointerDown={handleStagePointerDown}
          onKeyDown={handleStageKeyDown}
          onDoubleClick={() => {
            if (zoom > 1) setPan({ x: 0, y: 0 });
          }}
          className={cn(
            "relative h-[clamp(220px,44dvh,420px)] overflow-clip select-none touch-none focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
            backdrop === "dark" ? "bg-background" : "bg-foreground",
            zoom > 1 ? (panning ? "cursor-grabbing" : "cursor-grab") : "cursor-default",
          )}
          style={stageStyle}
        >
          {(view !== "vector" || !vectorUrl) && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{ clipPath: split ? `inset(0 ${100 - splitPercent}% 0 0)` : undefined }}
            >
              <div
                className="relative size-full origin-center"
                style={{ transform: contentTransform }}
              >
                <CdnImage
                  src={url}
                  alt={t("floatingToolbar.vectorize_original")}
                  draggable={false}
                  onLoad={(event) => {
                    const { naturalWidth, naturalHeight } = event.currentTarget;
                    if (naturalWidth > 0 && naturalHeight > 0) {
                      setLoadedSize({ url, width: naturalWidth, height: naturalHeight });
                    }
                  }}
                  className="absolute inset-0 size-full object-contain"
                />
              </div>
            </div>
          )}
          {view !== "original" && vectorUrl && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{ clipPath: split ? `inset(0 0 0 ${splitPercent}%)` : undefined }}
            >
              <div
                className="relative size-full origin-center"
                style={{ transform: contentTransform }}
              >
                {/* cdn-image-ok: local data:image/svg+xml vector preview */}
                <img
                  src={vectorUrl}
                  alt={t("floatingToolbar.vectorize_vector")}
                  draggable={false}
                  className="absolute inset-0 size-full object-contain"
                />
              </div>
            </div>
          )}
          {split && (
            <div
              role="slider"
              tabIndex={0}
              aria-label={t("floatingToolbar.vectorizeSplitHandle")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(splitPercent)}
              onPointerDown={handleSplitPointerDown}
              onKeyDown={handleSplitKeyDown}
              style={{ left: `${splitPercent}%` }}
              className="group absolute inset-y-0 z-10 flex w-7 -translate-x-1/2 cursor-ew-resize items-center justify-center touch-none focus-visible:outline-hidden"
            >
              <div className="h-full w-px bg-white/85 shadow-[0_0_0_1px_rgba(0,0,0,0.45)]" />
              <span className="absolute flex h-7 w-7 items-center justify-center rounded-full border border-border/80 bg-popover/95 text-foreground shadow-md backdrop-blur-sm transition-transform group-hover:scale-105 group-focus-visible:ring-2 group-focus-visible:ring-ring">
                <ArrowsLeftRightIcon className="h-3.5 w-3.5" />
              </span>
            </div>
          )}
        </section>
        {split && (
          <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-between text-xs font-medium">
            <span
              className={cn(
                "rounded-md bg-popover/90 px-2 py-1 shadow-sm transition-opacity",
                splitPercent < 14 && "opacity-35",
              )}
            >
              {t("floatingToolbar.vectorize_original")}
            </span>
            <span
              className={cn(
                "rounded-md bg-popover/90 px-2 py-1 shadow-sm transition-opacity",
                splitPercent > 86 && "opacity-35",
              )}
            >
              {t("floatingToolbar.vectorize_vector")}
            </span>
          </div>
        )}
        {progress && (
          <div
            role="status"
            className="pointer-events-none absolute inset-x-3 bottom-3 z-20 mx-auto w-fit max-w-[90%] rounded-xl bg-popover/95 px-3 py-2 text-xs shadow-md"
          >
            <div className="flex flex-wrap items-center gap-2">
              <BerryonLoader size="inline" />
              {t(`floatingToolbar.vectorize_${progress.stage}`)}
              {"receivedBytes" in progress && (
                <span className="tabular-nums text-muted-foreground">
                  {t("floatingToolbar.vectorizeProgress", {
                    received: formatCompressBytes(progress.receivedBytes),
                    total: formatCompressBytes(progress.totalBytes),
                  })}
                </span>
              )}
            </div>
            {"receivedBytes" in progress && (
              <progress
                className="mt-2 block h-1 w-full accent-primary"
                value={progress.receivedBytes}
                max={progress.totalBytes}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
