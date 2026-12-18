import {
  ArrowCounterClockwiseIcon,
  ImageSquareIcon,
  PlusIcon,
  SlidersHorizontalIcon,
  SparkleIcon,
  TrashIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import type { MockupBlendMode, MockupDecalLayer } from "@repo/shared";
import { quoteImageMicroUsd } from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  stopEventPropagation,
  type TLImageShape,
  type TLShapeId,
  useEditor,
  useValue,
} from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useSession } from "@/lib/auth-client";
import { requestCanvasSave } from "@/lib/canvas-events";
import { promptFirstPurchase } from "@/lib/first-purchase";
import type { ImageMeta } from "@/lib/image-assets";
import { normalizeImageFile } from "@/lib/image-upload-file";
import { isComposingKey } from "@/lib/ime-keyboard";
import { loadDecalImage } from "@/lib/mockup/webgl-mockup-engine";
import {
  hasOpenOverlaySurface,
  isEditableKeyboardTarget,
  ownsOverlayKeyboard,
} from "@/lib/overlay-keyboard";
import {
  createMockupDecal,
  MOCKUP_SHAPE_TYPE,
  parseMockupDecals,
  serializeMockupDecals,
  type TLMockupShape,
} from "@/lib/shapes/mockup/mockup-types";
import { cn } from "@/lib/utils";
import { useMockupStore } from "@/stores/use-mockup-store";
import { uploadReferenceImageFile } from "../reference-image-upload";
import { useCanvasCost } from "../use-canvas-cost";
import {
  MOCKUP_POLISH,
  rasterizeMockupShape,
  revertMockupToImageShape,
  submitMockupAiPolish,
} from "./mockup-actions";

interface MockupToolbarProps {
  projectId?: string;
}

const BLEND_MODES: readonly MockupBlendMode[] = ["realistic", "multiply", "screen", "normal"];

export function MockupToolbar({ projectId }: MockupToolbarProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { data: session } = useSession();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const selectedDecalId = useMockupStore((s) => s.selectedDecalId);

  const [isRasterizing, setIsRasterizing] = useState(false);
  const quoteCost = useCanvasCost();
  const { cost, approvedMicroUsd } = quoteCost(
    () =>
      quoteImageMicroUsd({
        modelId: MOCKUP_POLISH.model,
        imageSize: MOCKUP_POLISH.imageSize,
        numberOfImages: MOCKUP_POLISH.numberOfImages,
        referenceImageCount: 2,
      }).microUsd,
  );
  const [isPolishing, setIsPolishing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);

  const selectedMockup = useValue("selected mockup shape", () => {
    const shapes = editor.getSelectedShapes();
    if (shapes.length !== 1 || shapes[0].type !== MOCKUP_SHAPE_TYPE) return null;
    return shapes[0] as TLMockupShape;
  }, [editor]);

  const screenPos = useValue("selected mockup toolbar position", () => {
    const shapes = editor.getSelectedShapes();
    if (shapes.length !== 1 || shapes[0].type !== MOCKUP_SHAPE_TYPE) return null;
    const bounds = editor.getShapePageBounds(shapes[0].id);
    if (!bounds) return null;
    const bottomCenter = editor.pageToScreen({
      x: bounds.x + bounds.w / 2,
      y: bounds.y + bounds.h,
    });
    return { x: bottomCenter.x, y: bottomCenter.y + 16 };
  }, [editor]);

  const canvasImages = useValue("mockup canvas image picker candidates", () => {
    if (!addMenuOpen) return [];
    return editor
      .getCurrentPageShapes()
      .filter((s): s is TLImageShape => s.type === "image")
      .map((shape) => {
        const asset = shape.props.assetId ? editor.getAsset(shape.props.assetId) : null;
        const src = asset?.type === "image" ? asset.props.src : null;
        const meta = shape.meta as ImageMeta | undefined;
        if (!src || meta?.source === "uploading" || meta?.source === "generating") return null;
        return {
          id: shape.id,
          src,
          name: meta?.name || meta?.originalFileName?.replace(/\.[a-z0-9]{2,5}$/i, "") || "Image",
        };
      })
      .filter((item): item is { id: TLShapeId; src: string; name: string } => item !== null);
  }, [addMenuOpen, editor]);

  const decals = useMemo(
    () => (selectedMockup ? parseMockupDecals(selectedMockup.props.decalsJson) : []),
    [selectedMockup],
  );

  const activeDecal = useMemo(
    () => decals.find((d) => d.id === selectedDecalId) ?? decals.at(-1) ?? null,
    [decals, selectedDecalId],
  );

  const updateDecals = useCallback(
    (updater: (current: MockupDecalLayer[]) => MockupDecalLayer[]) => {
      if (!selectedMockup) return;
      const latest = editor.getShape(selectedMockup.id) as TLMockupShape | undefined;
      if (!latest || latest.type !== MOCKUP_SHAPE_TYPE) return;
      const next = updater(parseMockupDecals(latest.props.decalsJson));
      editor.updateShape<TLMockupShape>({
        id: latest.id,
        type: MOCKUP_SHAPE_TYPE,
        props: { decalsJson: serializeMockupDecals(next) },
      });
      requestCanvasSave();
    },
    [editor, selectedMockup],
  );

  // Backspace / Delete removes the currently selected decal while a Mockup shape is selected
  useEffect(() => {
    if (!selectedMockup || !activeDecal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Backspace" && event.key !== "Delete") return;
      if (
        event.defaultPrevented ||
        isComposingKey(event) ||
        isEditableKeyboardTarget(event.target) ||
        isEditableKeyboardTarget(document.activeElement) ||
        ownsOverlayKeyboard(event.target) ||
        ownsOverlayKeyboard(document.activeElement) ||
        hasOpenOverlaySurface()
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const targetId = activeDecal.id;
      updateDecals((curr) => curr.filter((item) => item.id !== targetId));
      useMockupStore.getState().setSelectedDecalId(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [activeDecal, selectedMockup, updateDecals]);

  if (!selectedMockup || !screenPos) return null;

  const isLoadingSurface = selectedMockup.props.surfaceMode === "loading";

  const addDecalFromUrl = async (src: string, name?: string) => {
    try {
      const img = await loadDecalImage(src);
      const surfaceAspect = selectedMockup.props.w / Math.max(selectedMockup.props.h, 1);
      const imgAspect = img.naturalWidth / Math.max(img.naturalHeight, 1);
      const w = 0.36;
      const h = Math.min(0.8, Math.max(0.08, (w * surfaceAspect) / imgAspect));
      const decal = createMockupDecal({ src, name, x: 0.5, y: 0.5, w, h });
      updateDecals((curr) => [...curr, decal]);
      useMockupStore.getState().setSelectedDecalId(decal.id);
      setAddMenuOpen(false);
    } catch {
      toast.error(t("mockup.addDecalFailed"));
    }
  };

  const handleUploadDecal = async (file: File) => {
    if (!projectId) return;
    setIsUploading(true);
    try {
      const normalized = await normalizeImageFile(file);
      if (!normalized) {
        toast.error(t("errors.uploadUnsupportedType"));
        return;
      }
      const uploaded = await uploadReferenceImageFile({ projectId, file: normalized });
      await addDecalFromUrl(uploaded.r2Url, file.name.replace(/\.[a-z0-9]{2,5}$/i, ""));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("mockup.addDecalFailed"));
    } finally {
      setIsUploading(false);
    }
  };

  const handleRasterize = async () => {
    if (!projectId || isRasterizing || isLoadingSurface) return;
    setIsRasterizing(true);
    try {
      await rasterizeMockupShape({ editor, mockupShapeId: selectedMockup.id, projectId });
      toast.success(t("mockup.rasterizedToast"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("mockup.rasterizeFailed"));
    } finally {
      setIsRasterizing(false);
    }
  };

  const handleAiPolish = async () => {
    if (!projectId || !session?.user.id || isPolishing || isLoadingSurface || decals.length === 0) {
      return;
    }
    setIsPolishing(true);
    try {
      if (await promptFirstPurchase(session.user.id)) return;
      await submitMockupAiPolish({
        editor,
        mockupShapeId: selectedMockup.id,
        projectId,
        approvedMicroUsd,
      });
      toast.success(t("mockup.aiPolishSubmitted"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("mockup.aiPolishFailed"));
    } finally {
      setIsPolishing(false);
    }
  };

  const patchActiveDecal = (patch: Partial<MockupDecalLayer>) => {
    if (!activeDecal) return;
    updateDecals((curr) =>
      curr.map((item) => (item.id === activeDecal.id ? { ...item, ...patch } : item)),
    );
  };

  const clampedTop = Math.min(window.innerHeight - 84, Math.max(76, screenPos.y));
  const clampedLeft = Math.min(window.innerWidth - 240, Math.max(240, screenPos.x));

  const btnClass =
    "inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent/80 disabled:cursor-not-allowed disabled:opacity-45";

  return (
    <OverlayLayer.Provider value={280}>
      <TooltipProvider delayDuration={150}>
        <div
          data-mockup-toolbar
          role="toolbar"
          aria-label={t("mockup.toolbarLabel")}
          style={{
            left: clampedLeft,
            top: clampedTop,
            transform: "translateX(-50%)",
            overscrollBehavior: "contain",
          }}
          onPointerDown={stopEventPropagation}
          onWheel={(event) => {
            if (Math.abs(event.deltaX) > 0) event.preventDefault();
            event.stopPropagation();
          }}
          className="pointer-events-auto fixed z-280 flex w-max items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-popover/96 p-1 shadow-[0_14px_36px_rgba(0,0,0,0.45)] backdrop-blur-xl"
        >
          {/* Add Decal (upload or pick from canvas) */}
          <Popover open={addMenuOpen} onOpenChange={setAddMenuOpen}>
            <PopoverTrigger asChild>
              <button type="button" disabled={isLoadingSurface || isUploading} className={btnClass}>
                {isUploading ? (
                  <BerryOrbit className="size-3.5" />
                ) : (
                  <PlusIcon className="h-3.5 w-3.5" />
                )}
                <span>{t("mockup.addDecal")}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent
              side="top"
              align="start"
              sideOffset={10}
              style={{ zIndex: 320 }}
              className="w-64 rounded-2xl border border-border/80 bg-popover/98 p-2 shadow-xl backdrop-blur-xl"
              onPointerDown={stopEventPropagation}
            >
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
              >
                <UploadSimpleIcon className="h-4 w-4 text-muted-foreground" />
                <span>{t("mockup.uploadDecal")}</span>
              </button>
              {canvasImages.length > 0 ? (
                <>
                  <div className="mt-2 mb-1 px-2 text-[11px] font-medium text-muted-foreground">
                    {t("mockup.pickFromCanvas")}
                  </div>
                  <div className="grid max-h-44 grid-cols-3 gap-1.5 overflow-y-auto p-0.5">
                    {canvasImages.map((img) => (
                      <button
                        key={img.id}
                        type="button"
                        title={img.name}
                        onClick={() => void addDecalFromUrl(img.src, img.name)}
                        className="group relative aspect-square cursor-pointer overflow-hidden rounded-lg border border-border/70 bg-muted transition-all hover:border-primary"
                      >
                        <CdnImage
                          src={img.src}
                          alt={img.name}
                          className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
                        />
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
            </PopoverContent>
          </Popover>

          {/* Live Decal Surface Adjustments */}
          {activeDecal ? (
            <Popover open={adjustOpen} onOpenChange={setAdjustOpen}>
              <PopoverTrigger asChild>
                <button type="button" className={btnClass}>
                  <SlidersHorizontalIcon className="h-3.5 w-3.5" />
                  <span>{t("mockup.adjust")}</span>
                </button>
              </PopoverTrigger>
              <PopoverContent
                side="top"
                align="center"
                sideOffset={10}
                style={{ zIndex: 320 }}
                className="w-72 space-y-3 rounded-2xl border border-border/80 bg-popover/98 p-3.5 shadow-xl backdrop-blur-xl"
                onPointerDown={stopEventPropagation}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">
                    {activeDecal.name || t("mockup.decalSettings")}
                  </span>
                  <button
                    type="button"
                    aria-label={t("mockup.removeDecal")}
                    onClick={() => {
                      updateDecals((curr) => curr.filter((item) => item.id !== activeDecal.id));
                      useMockupStore.getState().setSelectedDecalId(null);
                      setAdjustOpen(false);
                    }}
                    className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                    <span>{t("mockup.removeDecal")}</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  <SliderRow
                    label={t("mockup.warpStrength")}
                    value={Math.round(activeDecal.warpStrength * 100)}
                    onChange={(val) => patchActiveDecal({ warpStrength: val / 100 })}
                  />
                  <SliderRow
                    label={t("mockup.lightingStrength")}
                    value={Math.round(activeDecal.lightingStrength * 100)}
                    onChange={(val) => patchActiveDecal({ lightingStrength: val / 100 })}
                  />
                  <SliderRow
                    label={t("mockup.opacity")}
                    min={10}
                    value={Math.round(activeDecal.opacity * 100)}
                    onChange={(val) => patchActiveDecal({ opacity: val / 100 })}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-muted-foreground">
                    {t("mockup.blendMode")}
                  </div>
                  <div className="grid grid-cols-4 gap-1 rounded-xl bg-muted/60 p-1">
                    {BLEND_MODES.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => patchActiveDecal({ blendMode: mode })}
                        className={cn(
                          "h-6 cursor-pointer rounded-lg text-[11px] font-medium transition-colors",
                          activeDecal.blendMode === mode
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {t(`mockup.blend_${mode}`)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-0.5">
                  <span className="text-xs text-foreground">{t("mockup.clipToSubject")}</span>
                  <Switch
                    checked={activeDecal.clipToSubject}
                    onCheckedChange={(checked) => patchActiveDecal({ clipToSubject: checked })}
                  />
                </div>
              </PopoverContent>
            </Popover>
          ) : null}

          <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border/80" />

          {/* Instant 0-credit Rasterize */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled={isLoadingSurface || isRasterizing}
                onClick={() => void handleRasterize()}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isRasterizing ? (
                  <BerryOrbit className="size-3.5" />
                ) : (
                  <ImageSquareIcon className="h-3.5 w-3.5" />
                )}
                <span>{t("mockup.rasterize")}</span>
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("mockup.rasterizeHelp")}</TooltipContent>
          </Tooltip>

          {/* Optional 1-click AI Studio Polish */}
          {decals.length > 0 ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={isLoadingSurface || isPolishing}
                  onClick={() => void handleAiPolish()}
                  className={btnClass}
                >
                  {isPolishing ? (
                    <BerryOrbit className="size-3.5" />
                  ) : (
                    <SparkleIcon className="h-3.5 w-3.5" weight="fill" />
                  )}
                  <span>{t("mockup.aiPolish")}</span>
                  {cost && <span className="tabular-nums">{cost}</span>}
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("mockup.aiPolishHelp")}</TooltipContent>
            </Tooltip>
          ) : null}

          {/* Revert to original image */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={t("mockup.revert")}
                onClick={() => revertMockupToImageShape(editor, selectedMockup.id)}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground"
              >
                <ArrowCounterClockwiseIcon className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("mockup.revert")}</TooltipContent>
          </Tooltip>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void handleUploadDecal(file);
            }}
          />
        </div>
      </TooltipProvider>
    </OverlayLayer.Provider>
  );
}

function SliderRow({
  label,
  value,
  min = 0,
  max = 100,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums text-foreground">{value}%</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-1.5 w-full cursor-pointer accent-primary"
      />
    </div>
  );
}
