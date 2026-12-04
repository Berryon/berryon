import { ArrowsClockwiseIcon, TShirtIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import type { MockupDecalLayer } from "@repo/shared";
import {
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { stopEventPropagation, useEditor, useValue } from "tldraw";
import { CdnImage } from "@/components/common/cdn-image";
import { Shimmer } from "@/components/ui/shimmer";
import { requestCanvasSave } from "@/lib/canvas-events";
import { normalizeImageFile } from "@/lib/image-upload-file";
import {
  getCachedMockupSurface,
  type PreparedMockupSurface,
  prepareMockupSurface,
} from "@/lib/mockup/mockup-surface-maps";
import { loadDecalImage, WebGLMockupRenderer } from "@/lib/mockup/webgl-mockup-engine";
import {
  createMockupDecal,
  parseMockupDecals,
  serializeMockupDecals,
  type TLMockupShape,
} from "@/lib/shapes/mockup/mockup-types";
import { cn } from "@/lib/utils";
import { useAIStore } from "@/stores/use-ai-store";
import { useMockupStore } from "@/stores/use-mockup-store";
import { uploadReferenceImageFile } from "../reference-image-upload";

interface MockupShapeComponentProps {
  shape: TLMockupShape;
}

export function MockupShapeComponent({ shape }: MockupShapeComponentProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const projectId = useAIStore((s) => s.projectId);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WebGLMockupRenderer | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedDecalId = useMockupStore((s) => s.selectedDecalId);
  const dragPreview = useMockupStore((s) =>
    s.dragPreview?.mockupShapeId === shape.id ? s.dragPreview : null,
  );
  const isShapeSelected = useValue(
    "mockup shape selected",
    () => editor.getSelectedShapeIds().includes(shape.id),
    [editor, shape.id],
  );
  const zoom = useValue("mockup zoom", () => editor.getZoomLevel(), [editor]);

  const [surface, setSurface] = useState<PreparedMockupSurface | null>(() =>
    getCachedMockupSurface(shape.props.baseUrl),
  );
  const [renderedOnce, setRenderedOnce] = useState(false);
  const [isFileDragOver, setIsFileDragOver] = useState(false);
  const [isUploadingDecal, setIsUploadingDecal] = useState(false);

  const decals = useMemo(() => parseMockupDecals(shape.props.decalsJson), [shape.props.decalsJson]);
  const effectiveDecals = useMemo(
    () => (dragPreview ? [...decals, dragPreview.decal] : decals),
    [decals, dragPreview],
  );

  // Prepare / hydrate surface maps (AI depth + foreground mask or instant client fallback)
  useEffect(() => {
    if (!shape.props.baseUrl) return;
    let cancelled = false;
    void prepareMockupSurface({ projectId, imageUrl: shape.props.baseUrl })
      .then((prepared) => {
        if (cancelled) return;
        setSurface(prepared);
        if (shape.props.surfaceMode === "loading") {
          editor.updateShape({
            id: shape.id,
            type: "mockup",
            props: {
              surfaceMode: prepared.mode,
              naturalW: prepared.naturalWidth,
              naturalH: prepared.naturalHeight,
            },
          });
        }
      })
      .catch((error) => {
        console.error("[MockupShapeComponent] Surface preparation failed:", error);
      });
    return () => {
      cancelled = true;
    };
  }, [editor, projectId, shape.id, shape.props.baseUrl, shape.props.surfaceMode]);

  // Register canvas ref for export/rasterize
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    useMockupStore.getState().registerCanvas(shape.id, el);
    const renderer = new WebGLMockupRenderer(el);
    rendererRef.current = renderer;
    return () => {
      useMockupStore.getState().registerCanvas(shape.id, null);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [shape.id]);

  // Re-render WebGL surface + decals smoothly via requestAnimationFrame
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !surface) return;
    let cancelled = false;
    const raf = requestAnimationFrame(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const maxEdge = 1536;
      const scale = Math.min(1, maxEdge / Math.max(shape.props.w * dpr, shape.props.h * dpr, 1));
      const outW = Math.max(64, Math.round(shape.props.w * dpr * scale));
      const outH = Math.max(64, Math.round(shape.props.h * dpr * scale));
      void renderer.render(surface, effectiveDecals, outW, outH).then(() => {
        if (!cancelled) setRenderedOnce(true);
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [effectiveDecals, shape.props.h, shape.props.w, surface]);

  const updateDecals = useCallback(
    (updater: (current: MockupDecalLayer[]) => MockupDecalLayer[]) => {
      const latest = editor.getShape(shape.id) as TLMockupShape | undefined;
      if (!latest || latest.type !== "mockup") return;
      const current = parseMockupDecals(latest.props.decalsJson);
      const next = updater(current);
      editor.updateShape({
        id: shape.id,
        type: "mockup",
        props: { decalsJson: serializeMockupDecals(next) },
      });
      requestCanvasSave();
    },
    [editor, shape.id],
  );

  const addDecalFromFile = useCallback(
    async (rawFile: File, dropNormalized?: { x: number; y: number }) => {
      if (!projectId) return;
      setIsUploadingDecal(true);
      try {
        const normalized = await normalizeImageFile(rawFile);
        if (!normalized) {
          toast.error(t("errors.uploadUnsupportedType"));
          return;
        }
        const uploaded = await uploadReferenceImageFile({ projectId, file: normalized });
        const img = await loadDecalImage(uploaded.r2Url);
        const surfaceAspect = shape.props.w / Math.max(shape.props.h, 1);
        const imgAspect = img.naturalWidth / Math.max(img.naturalHeight, 1);
        const w = 0.36;
        const h = (w * surfaceAspect) / imgAspect;
        const decal = createMockupDecal({
          src: uploaded.r2Url,
          name: rawFile.name.replace(/\.[a-z0-9]{2,5}$/i, ""),
          x: dropNormalized?.x ?? 0.5,
          y: dropNormalized?.y ?? 0.5,
          w,
          h: Math.min(0.8, Math.max(0.08, h)),
        });
        updateDecals((curr) => [...curr, decal]);
        useMockupStore.getState().setSelectedDecalId(decal.id);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t("mockup.addDecalFailed"));
      } finally {
        setIsUploadingDecal(false);
      }
    },
    [projectId, shape.props.h, shape.props.w, t, updateDecals],
  );

  const handleNativeDrop = (event: DragEvent<HTMLDivElement>) => {
    const file = event.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    event.preventDefault();
    event.stopPropagation();
    setIsFileDragOver(false);
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(0.9, Math.max(0.1, (event.clientX - rect.left) / Math.max(rect.width, 1)));
    const y = Math.min(0.9, Math.max(0.1, (event.clientY - rect.top) / Math.max(rect.height, 1)));
    void addDecalFromFile(file, { x, y });
  };

  const beginDecalMove = (decal: MockupDecalLayer, event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    stopEventPropagation(event);
    useMockupStore.getState().setSelectedDecalId(decal.id);

    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startX = decal.x;
    const startY = decal.y;

    const onMove = (moveEvent: PointerEvent) => {
      const currentZoom = editor.getZoomLevel();
      const dx = (moveEvent.clientX - startClientX) / (shape.props.w * currentZoom);
      const dy = (moveEvent.clientY - startClientY) / (shape.props.h * currentZoom);
      updateDecals((curr) =>
        curr.map((item) =>
          item.id === decal.id
            ? {
                ...item,
                x: Math.min(1.05, Math.max(-0.05, startX + dx)),
                y: Math.min(1.05, Math.max(-0.05, startY + dy)),
              }
            : item,
        ),
      );
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const beginDecalResize = (
    decal: MockupDecalLayer,
    corner: "tl" | "tr" | "br" | "bl",
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    if (event.button !== 0) return;
    event.preventDefault();
    stopEventPropagation(event);

    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startW = decal.w;
    const startH = decal.h;
    const aspect = startW / Math.max(startH, 0.001);
    const signX = corner === "tl" || corner === "bl" ? -1 : 1;
    const signY = corner === "tl" || corner === "tr" ? -1 : 1;

    const onMove = (moveEvent: PointerEvent) => {
      const currentZoom = editor.getZoomLevel();
      const dx = ((moveEvent.clientX - startClientX) / (shape.props.w * currentZoom)) * signX * 2;
      const dy = ((moveEvent.clientY - startClientY) / (shape.props.h * currentZoom)) * signY * 2;
      const delta = (dx + dy) / 2;
      const nextW = Math.min(1.3, Math.max(0.06, startW + delta));
      const nextH = moveEvent.shiftKey
        ? Math.min(1.3, Math.max(0.06, startH + dy))
        : Math.min(1.3, Math.max(0.06, nextW / aspect));
      updateDecals((curr) =>
        curr.map((item) => (item.id === decal.id ? { ...item, w: nextW, h: nextH } : item)),
      );
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const beginDecalRotate = (
    decal: MockupDecalLayer,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    if (event.button !== 0) return;
    event.preventDefault();
    stopEventPropagation(event);

    const bounds = editor.getShapePageBounds(shape.id);
    if (!bounds) return;
    const centerScreen = editor.pageToScreen({
      x: bounds.x + bounds.w * decal.x,
      y: bounds.y + bounds.h * decal.y,
    });
    const startAngle = Math.atan2(event.clientY - centerScreen.y, event.clientX - centerScreen.x);
    const startRotation = decal.rotation;

    const onMove = (moveEvent: PointerEvent) => {
      const angle = Math.atan2(
        moveEvent.clientY - centerScreen.y,
        moveEvent.clientX - centerScreen.x,
      );
      let nextRot = startRotation + (angle - startAngle);
      if (moveEvent.shiftKey) {
        const snap = Math.PI / 12;
        nextRot = Math.round(nextRot / snap) * snap;
      }
      updateDecals((curr) =>
        curr.map((item) => (item.id === decal.id ? { ...item, rotation: nextRot } : item)),
      );
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const isLoadingSurface = !surface || shape.props.surfaceMode === "loading";
  const showEmptyPrompt = !isLoadingSurface && effectiveDecals.length === 0;
  const activeDecal = isShapeSelected
    ? (decals.find((d) => d.id === selectedDecalId) ?? decals.at(-1) ?? null)
    : null;

  return (
    <div
      data-mockup-shape={shape.id}
      className="relative select-none"
      style={{ width: shape.props.w, height: shape.props.h }}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
          event.stopPropagation();
          setIsFileDragOver(true);
        }
      }}
      onDragLeave={() => setIsFileDragOver(false)}
      onDrop={handleNativeDrop}
    >
      {/* Floating header label above the mockup shape (matching Lovart) */}
      <div
        className="pointer-events-none absolute left-0 flex w-full items-center justify-between gap-2 pb-1.5 text-xs font-medium"
        style={{
          bottom: "100%",
          transform: `scale(${1 / zoom})`,
          transformOrigin: "left bottom",
          width: shape.props.w * zoom,
        }}
      >
        <span className="inline-flex items-center gap-1.5 text-primary">
          <TShirtIcon className="h-3.5 w-3.5 shrink-0" weight="fill" />
          <span className="truncate">{shape.props.name || t("mockup.title")}</span>
        </span>
        {shape.props.naturalW > 0 && shape.props.naturalH > 0 ? (
          <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
            {shape.props.naturalW} × {shape.props.naturalH}
          </span>
        ) : null}
      </div>

      {/* Main WebGL Mockup Surface */}
      <div
        className={cn(
          "relative h-full w-full overflow-hidden rounded-xl bg-muted/40 transition-shadow duration-150",
          (dragPreview || isFileDragOver) &&
            "ring-2 ring-primary ring-offset-2 ring-offset-background",
          isLoadingSurface && "mockup-sweep-blur",
        )}
      >
        {/* Instant base image fallback until WebGL finishes first frame */}
        {!renderedOnce && shape.props.baseUrl ? (
          <CdnImage
            src={shape.props.baseUrl}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            draggable={false}
          />
        ) : null}

        <canvas
          ref={canvasRef}
          className="pointer-events-none block h-full w-full object-cover"
          style={{ opacity: renderedOnce ? 1 : 0, transition: "opacity 140ms ease-out" }}
        />

        {/* Processing shimmer badge while building 3D depth/surface maps */}
        {isLoadingSurface || isUploadingDecal ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/25 backdrop-blur-[2px]">
            <div
              className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-popover/92 px-3.5 py-1.5 text-xs font-medium text-foreground shadow-lg backdrop-blur-md"
              style={{ transform: `scale(${1 / zoom})` }}
            >
              <Shimmer>
                {isUploadingDecal ? t("mockup.uploadingDecal") : t("mockup.preparingSurface")}
              </Shimmer>
            </div>
          </div>
        ) : null}

        {/* Centered "Drop an image here" pill when no decals are placed yet */}
        {showEmptyPrompt ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <button
              type="button"
              data-interactive-zone
              onPointerDown={stopEventPropagation}
              onClick={(event) => {
                event.stopPropagation();
                fileInputRef.current?.click();
              }}
              style={{ transform: `scale(${1 / zoom})` }}
              className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full border border-border/70 bg-background/72 px-4 py-2 text-xs font-medium text-foreground shadow-[0_10px_28px_rgba(0,0,0,0.38)] backdrop-blur-md transition-colors hover:bg-popover/95"
            >
              <UploadSimpleIcon className="h-3.5 w-3.5" />
              <span>{t("mockup.dropHint")}</span>
            </button>
          </div>
        ) : null}

        {/* Interactive decal gizmos when shape is selected */}
        {isShapeSelected && !isLoadingSurface && !dragPreview
          ? decals.map((decal) => {
              const isSelected = activeDecal?.id === decal.id;
              return (
                <div
                  key={decal.id}
                  data-interactive-zone
                  data-mockup-decal={decal.id}
                  onPointerDown={(event) => beginDecalMove(decal, event)}
                  className={cn(
                    "pointer-events-auto absolute cursor-move",
                    isSelected ? "ring-primary" : "hover:ring-1 hover:ring-primary/50",
                  )}
                  style={{
                    left: `${decal.x * 100}%`,
                    top: `${decal.y * 100}%`,
                    width: `${decal.w * 100}%`,
                    height: `${decal.h * 100}%`,
                    transform: `translate(-50%, -50%) rotate(${decal.rotation}rad)`,
                    border: isSelected ? `${1.5 / zoom}px solid hsl(var(--primary))` : "none",
                  }}
                >
                  {isSelected ? (
                    <>
                      {(["tl", "tr", "br", "bl"] as const).map((corner) => (
                        <button
                          key={corner}
                          type="button"
                          aria-label={t("mockup.resizeDecal")}
                          onPointerDown={(event) => beginDecalResize(decal, corner, event)}
                          className={cn(
                            "pointer-events-auto absolute h-3 w-3 rounded-full border-2 border-background bg-primary shadow-sm",
                            corner === "tl" && "-top-1.5 -left-1.5 cursor-nwse-resize",
                            corner === "tr" && "-top-1.5 -right-1.5 cursor-nesw-resize",
                            corner === "br" && "-right-1.5 -bottom-1.5 cursor-nwse-resize",
                            corner === "bl" && "-bottom-1.5 -left-1.5 cursor-nesw-resize",
                          )}
                          style={{ transform: `scale(${1 / zoom})` }}
                        />
                      ))}
                      <button
                        type="button"
                        aria-label={t("mockup.rotateDecal")}
                        onPointerDown={(event) => beginDecalRotate(decal, event)}
                        className="pointer-events-auto absolute -top-7 left-1/2 grid h-5 w-5 -translate-x-1/2 cursor-grab place-items-center rounded-full border border-border/80 bg-popover text-foreground shadow-sm active:cursor-grabbing"
                        style={{
                          transform: `translateX(-50%) scale(${1 / zoom})`,
                          transformOrigin: "center bottom",
                        }}
                      >
                        <ArrowsClockwiseIcon className="h-3 w-3" />
                      </button>
                    </>
                  ) : null}
                </div>
              );
            })
          : null}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void addDecalFromFile(file);
        }}
      />
    </div>
  );
}
