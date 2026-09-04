import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  ArrowsOutCardinal,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  PencilSimple,
} from "@phosphor-icons/react";
import type { EditTextLabDimensions, NormalizedPoint, OcrRegion } from "@repo/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

export type EditTextLabInspectorMode =
  | "source"
  | "protected"
  | "blink"
  | "difference"
  | "mask"
  | "raw";

type InspectorArtifacts = {
  differenceUrl?: string | null;
  maskUrl?: string | null;
  protectedUrl?: string | null;
  rawUrl?: string | null;
};

type Point = { x: number; y: number };

function rectanglePolygon(start: Point, end: Point): NormalizedPoint[] | null {
  const left = Math.min(start.x, end.x);
  const top = Math.min(start.y, end.y);
  const right = Math.max(start.x, end.x);
  const bottom = Math.max(start.y, end.y);
  if (right - left < 0.006 || bottom - top < 0.006) return null;
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];
}

function polygonBoxStyle(polygon: readonly NormalizedPoint[]) {
  const xs = polygon.map((point) => point.x);
  const ys = polygon.map((point) => point.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const right = Math.max(...xs);
  const bottom = Math.max(...ys);
  return {
    left: `${left * 100}%`,
    top: `${top * 100}%`,
    width: `${(right - left) * 100}%`,
    height: `${(bottom - top) * 100}%`,
  };
}

function getImageForMode(
  mode: EditTextLabInspectorMode,
  sourceUrl: string,
  artifacts: InspectorArtifacts,
  blinkOn: boolean,
): string | null {
  if (mode === "source" || (mode === "blink" && !blinkOn)) return sourceUrl;
  if (mode === "protected" || mode === "blink") return artifacts.protectedUrl ?? null;
  if (mode === "difference") return artifacts.differenceUrl ?? null;
  if (mode === "mask") return artifacts.maskUrl ? sourceUrl : null;
  return artifacts.rawUrl ?? null;
}

function isModeAvailable(mode: EditTextLabInspectorMode, artifacts: InspectorArtifacts): boolean {
  if (mode === "source") return true;
  if (mode === "protected" || mode === "blink") return Boolean(artifacts.protectedUrl);
  if (mode === "difference") return Boolean(artifacts.differenceUrl);
  if (mode === "mask") return Boolean(artifacts.maskUrl);
  return Boolean(artifacts.rawUrl);
}

function getViewportCursor(drawing: boolean, zoom: number): string {
  if (drawing) return "cursor-crosshair";
  return zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-default";
}

export function EditTextLabInspector({
  sourceUrl,
  dimensions,
  regions,
  selectedRegionId,
  artifacts,
  drawing,
  onCancelDrawing,
  onSelectRegion,
  onDrawRegion,
}: {
  sourceUrl: string;
  dimensions: EditTextLabDimensions;
  regions: readonly OcrRegion[];
  selectedRegionId: string | null;
  artifacts: InspectorArtifacts;
  drawing: boolean;
  onCancelDrawing: () => void;
  onSelectRegion: (regionId: string) => void;
  onDrawRegion: (polygon: NormalizedPoint[]) => void;
}) {
  const { t } = useTranslation("editTextLab");
  const viewportRef = useRef<HTMLDivElement>(null);
  const previousProtectedUrl = useRef(artifacts.protectedUrl);
  const [mode, setMode] = useState<EditTextLabInspectorMode>(() =>
    artifacts.protectedUrl ? "protected" : "source",
  );
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState<Point | null>(null);
  const [dragCurrent, setDragCurrent] = useState<Point | null>(null);
  const [panStart, setPanStart] = useState<Point | null>(null);
  const [blinkOn, setBlinkOn] = useState(false);

  useEffect(() => {
    if (mode !== "blink") return;
    const timer = window.setInterval(() => setBlinkOn((current) => !current), 650);
    return () => window.clearInterval(timer);
  }, [mode]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDragStart(null);
        setDragCurrent(null);
        setPanStart(null);
        onCancelDrawing();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onCancelDrawing]);

  useEffect(() => {
    if (!isModeAvailable(mode, artifacts)) setMode("source");
  }, [artifacts, mode]);

  useEffect(() => {
    if (drawing) setMode("source");
  }, [drawing]);

  useEffect(() => {
    if (artifacts.protectedUrl && artifacts.protectedUrl !== previousProtectedUrl.current) {
      setMode("protected");
    }
    previousProtectedUrl.current = artifacts.protectedUrl;
  }, [artifacts.protectedUrl]);

  const pendingPolygon = useMemo(
    () => (dragStart && dragCurrent ? rectanglePolygon(dragStart, dragCurrent) : null),
    [dragCurrent, dragStart],
  );
  const imageUrl = getImageForMode(mode, sourceUrl, artifacts, blinkOn);
  const modes: EditTextLabInspectorMode[] = [
    "source",
    "protected",
    "blink",
    "difference",
    "mask",
    "raw",
  ];

  const pointFromEvent = (event: React.PointerEvent<HTMLDivElement>): Point | null => {
    const element = viewportRef.current;
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const rawX = event.clientX - rect.left;
    const rawY = event.clientY - rect.top;
    const x = ((rawX - pan.x - centerX) / zoom + centerX) / rect.width;
    const y = ((rawY - pan.y - centerY) / zoom + centerY) / rect.height;
    return { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) };
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <section aria-label={t("accessibility.imageInspector")} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={mode} onValueChange={(value) => setMode(value as EditTextLabInspectorMode)}>
          <TabsList className="h-auto min-h-8 flex-wrap justify-start gap-0.5 p-0.5">
            {modes.map((candidate) => (
              <TabsTrigger
                key={candidate}
                value={candidate}
                disabled={!isModeAvailable(candidate, artifacts)}
                className="h-7 px-2.5 py-1 text-xs"
              >
                {t(`modes.${candidate}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <TooltipProvider delayDuration={250}>
          <div className="flex items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  aria-label={t("accessibility.zoomOut")}
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-md"
                  onClick={() => setZoom((value) => Math.max(1, value - 0.25))}
                >
                  <MagnifyingGlassMinus />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("tooltips.zoomOut")}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  aria-label={t("accessibility.zoomIn")}
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-md"
                  onClick={() => setZoom((value) => Math.min(3, value + 0.25))}
                >
                  <MagnifyingGlassPlus />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("tooltips.zoomIn")}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  aria-label={t("accessibility.resetZoom")}
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-md"
                  onClick={resetView}
                >
                  <ArrowsOutCardinal />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("tooltips.resetZoom")}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button
                    type="button"
                    aria-label={t("accessibility.drawRegion")}
                    variant={drawing ? "secondary" : "ghost"}
                    size="icon"
                    className="h-8 w-8 rounded-md"
                    disabled
                  >
                    <PencilSimple />
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>{t("tooltips.drawRegion")}</TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      </div>

      <div
        ref={viewportRef}
        className={cn(
          "relative mx-auto touch-none overflow-hidden rounded-md border border-border bg-muted/30",
          mode === "difference" && "bg-black",
          getViewportCursor(drawing, zoom),
        )}
        style={{
          aspectRatio: `${dimensions.width} / ${dimensions.height}`,
          width: `min(100%, ${(70 * dimensions.width) / dimensions.height}vh)`,
        }}
        onPointerDown={(event) => {
          const point = pointFromEvent(event);
          if (!point) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          if (drawing) {
            setDragStart(point);
            setDragCurrent(point);
          } else if (zoom > 1) {
            setPanStart({ x: event.clientX - pan.x, y: event.clientY - pan.y });
          }
        }}
        onPointerMove={(event) => {
          if (drawing && dragStart) setDragCurrent(pointFromEvent(event));
          if (panStart) setPan({ x: event.clientX - panStart.x, y: event.clientY - panStart.y });
        }}
        onPointerUp={(event) => {
          if (drawing && dragStart) {
            const polygon = rectanglePolygon(dragStart, pointFromEvent(event) ?? dragStart);
            if (polygon) onDrawRegion(polygon);
          }
          setDragStart(null);
          setDragCurrent(null);
          setPanStart(null);
        }}
        onPointerCancel={() => {
          setDragStart(null);
          setDragCurrent(null);
          setPanStart(null);
        }}
      >
        <div
          className="absolute inset-0 origin-center"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          {imageUrl ? (
            <CdnImage
              src={imageUrl}
              alt={t(mode === "source" ? "accessibility.sourceImage" : "accessibility.resultImage")}
              className="h-full w-full select-none object-contain"
              draggable={false}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground text-sm">
              {t("modes.unavailable")}
            </div>
          )}
          {mode === "mask" && artifacts.maskUrl ? (
            <CdnImage
              src={artifacts.maskUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full select-none object-contain opacity-60 mix-blend-screen"
              draggable={false}
            />
          ) : null}
          {mode === "source" ? (
            <div className="absolute inset-0">
              {regions.map((region) => (
                <button
                  key={region.id}
                  type="button"
                  aria-label={
                    region.id === selectedRegionId
                      ? t("accessibility.selectedOverlay")
                      : region.text
                  }
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelectRegion(region.id);
                  }}
                  className={cn(
                    "absolute border-2 text-left shadow-xs transition-colors",
                    region.id === selectedRegionId
                      ? "border-primary bg-primary/20 ring-1 ring-background"
                      : "border-amber-400/90 bg-amber-300/10 hover:bg-amber-300/20",
                  )}
                  style={polygonBoxStyle(region.polygon)}
                />
              ))}
              {pendingPolygon ? (
                <div
                  className="absolute border-2 border-dashed border-primary bg-primary/15"
                  style={polygonBoxStyle(pendingPolygon)}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
