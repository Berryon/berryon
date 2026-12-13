import {
  ArrowCounterClockwiseIcon,
  CaretDownIcon,
  CopyIcon,
  DownloadIcon,
  PaletteIcon,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor, useValue } from "tldraw";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { requestCanvasSave } from "@/lib/canvas-events";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { SVG_SHAPE_TYPE, type SvgShape } from "@/lib/shapes/svg/svg-shape-util";
import {
  copySvgToClipboard,
  downloadSvgAsPng,
  downloadSvgFile,
  getEffectiveSvgText,
} from "@/lib/svg/canvas-svg-export";
import {
  extractSvgPalette,
  isTransparentSvgOverride,
  normalizeSvgColor,
  SVG_INLINE_SWATCH_LIMIT,
  SVG_RECOLOR_PRESETS,
  SVG_TRANSPARENT_COLOR,
  type SvgPaletteSwatch,
} from "@/lib/svg/svg-palette";
import { useAIStore } from "@/stores/use-ai-store";
import { useDockSafeViewport } from "./floating-toolbar";
import { getImageToolbarPosition, MEDIA_LABEL_HEIGHT } from "./image-toolbar-position";

function readColorOverrides(meta: Record<string, unknown> | undefined): Record<string, string> {
  const raw = meta?.colorOverrides;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return { ...(raw as Record<string, string>) };
}

const CHECKERBOARD_STYLE = {
  backgroundImage:
    "repeating-conic-gradient(rgba(255,255,255,0.34) 0% 25%, rgba(255,255,255,0.10) 0% 50%)",
  backgroundSize: "8px 8px",
} as const;

function CheckerboardSlash() {
  return (
    <span className="relative block h-full w-full" style={CHECKERBOARD_STYLE}>
      <svg
        viewBox="0 0 24 24"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <line
          x1="5"
          y1="19"
          x2="19"
          y2="5"
          stroke="#F87171"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

interface SwatchColorEditorProps {
  swatch: SvgPaletteSwatch;
  activeOverride: string | undefined;
  hexDraft: string;
  setHexDraft: (val: string) => void;
  onSelectColor: (sourceHex: string, targetColor: string) => void;
}

function SwatchColorEditor({
  swatch,
  activeOverride,
  hexDraft,
  setHexDraft,
  onSelectColor,
}: SwatchColorEditorProps) {
  const { t } = useTranslation("canvas");
  const isTransparent = isTransparentSvgOverride(activeOverride);
  const activeHex = !isTransparent && activeOverride ? activeOverride : swatch.hex;
  const isModified = Boolean(activeOverride);

  return (
    <>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold">{t("svgToolbar.replaceColor")}</span>
        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
          {t("svgToolbar.freeInstantBadge")}
        </span>
      </div>
      <div className="mb-3 grid grid-cols-8 gap-1.5">
        <button
          type="button"
          data-testid="svg-preset-transparent"
          aria-label={t("svgToolbar.makeTransparent")}
          title={t("svgToolbar.makeTransparent")}
          onClick={() => {
            setHexDraft("");
            onSelectColor(swatch.hex, SVG_TRANSPARENT_COLOR);
          }}
          className={`h-6 w-6 overflow-hidden rounded-full border transition-transform hover:scale-110 ${
            isTransparent ? "border-foreground ring-2 ring-primary/50" : "border-border/80"
          }`}
        >
          <CheckerboardSlash />
        </button>
        {SVG_RECOLOR_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            data-testid={`svg-preset-${preset.slice(1)}`}
            aria-label={preset}
            onClick={() => {
              setHexDraft(preset);
              onSelectColor(swatch.hex, preset);
            }}
            className={`h-6 w-6 rounded-full border transition-transform hover:scale-110 ${
              !isTransparent && activeHex === preset
                ? "border-foreground ring-2 ring-primary/50"
                : "border-border/80"
            }`}
            style={{ backgroundColor: preset }}
          />
        ))}
      </div>
      <div className="flex items-center gap-2">
        <label className="relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-[7px] border border-border">
          <input
            type="color"
            value={activeHex}
            aria-label={t("svgToolbar.customColor")}
            onChange={(e) => {
              const next = e.currentTarget.value.toUpperCase();
              setHexDraft(next);
              onSelectColor(swatch.hex, next);
            }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
          {isTransparent ? (
            <CheckerboardSlash />
          ) : (
            <span className="block h-full w-full" style={{ backgroundColor: activeHex }} />
          )}
        </label>
        <input
          type="text"
          value={isTransparent ? "" : hexDraft}
          placeholder={isTransparent ? t("svgToolbar.transparentActive") : swatch.hex}
          maxLength={7}
          onChange={(e) => {
            const val = e.currentTarget.value.toUpperCase();
            setHexDraft(val);
            if (/^#[0-9A-F]{6}$/.test(val)) {
              onSelectColor(swatch.hex, val);
            }
          }}
          className="h-7 min-w-0 flex-1 rounded-[7px] border border-border bg-background/80 px-2 font-mono text-xs text-foreground placeholder:font-sans placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
        {isModified && (
          <button
            type="button"
            onClick={() => {
              setHexDraft(swatch.hex);
              onSelectColor(swatch.hex, swatch.hex);
            }}
            className="inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-[7px] px-2 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            {t("svgToolbar.revertOne")}
          </button>
        )}
      </div>
    </>
  );
}

export function SvgToolbar() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const editMode = useAIStore((s) => s.editMode);
  const infoShapeId = useAIStore((s) => s.infoShapeId);
  const dockSafeViewport = useDockSafeViewport(editor);
  const [toolbarSize, setToolbarSize] = useState({ width: 420, height: 42 });
  const [topBarBottom, setTopBarBottom] = useState(0);
  const [openSwatchHex, setOpenSwatchHex] = useState<string | null>(null);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [selectedOverflowHex, setSelectedOverflowHex] = useState<string | null>(null);
  const [hexDraft, setHexDraft] = useState("");
  const observerRef = useRef<ResizeObserver | null>(null);

  const setToolbarElement = useCallback((el: HTMLDivElement | null) => {
    observerRef.current?.disconnect();
    if (!el) return;
    const obs = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      setToolbarSize((cur) =>
        cur.width === width && cur.height === height ? cur : { width, height },
      );
    });
    obs.observe(el);
    observerRef.current = obs;
  }, []);

  useLayoutEffect(() => {
    const topBar = document.querySelector<HTMLElement>("[data-canvas-top-bar]");
    if (!topBar) return;
    const update = () => {
      const bounds = topBar.getBoundingClientRect();
      setTopBarBottom(bounds.height > 0 ? bounds.bottom : 0);
    };
    const observer = new ResizeObserver(update);
    observer.observe(topBar);
    update();
    return () => observer.disconnect();
  }, []);

  const selectedShape = useValue("selected single svg", () => {
    if (
      editor.isIn("select.brushing") ||
      editor.isIn("select.translating") ||
      editor.isIn("select.resizing") ||
      editor.isIn("select.rotating")
    ) {
      return null;
    }
    const shapes = editor.getSelectedShapes();
    if (shapes.length !== 1 || shapes[0].type !== SVG_SHAPE_TYPE) return null;
    return shapes[0] as SvgShape;
  }, [editor]);

  const shapeId = selectedShape?.id ?? null;

  useEffect(() => {
    void shapeId;
    setOpenSwatchHex(null);
    setOverflowOpen(false);
    setSelectedOverflowHex(null);
  }, [shapeId]);

  const bounds = useValue(
    "svg toolbar bounds",
    () => (shapeId ? editor.getShapePageBounds(shapeId as TLShapeId) : null),
    [editor, shapeId],
  );

  const rawSvgText = selectedShape?.props.svgText;
  const palette = useMemo(
    () => (rawSvgText ? extractSvgPalette(rawSvgText, 16) : []),
    [rawSvgText],
  );
  const inlineSwatches = palette.slice(0, SVG_INLINE_SWATCH_LIMIT);
  const overflowSwatches = palette.slice(SVG_INLINE_SWATCH_LIMIT);
  const activeOverflowSwatch =
    overflowSwatches.find((s) => s.hex === selectedOverflowHex) ?? overflowSwatches[0] ?? null;

  if (!selectedShape || !bounds || editMode !== "normal" || infoShapeId) return null;

  const topLeft = editor.pageToScreen({ x: bounds.x, y: bounds.y });
  const bottomRight = editor.pageToScreen({ x: bounds.maxX, y: bounds.maxY });
  const position = getImageToolbarPosition(
    { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y },
    dockSafeViewport,
    toolbarSize,
    topBarBottom,
    MEDIA_LABEL_HEIGHT,
  );
  if (!position) return null;

  const meta = (selectedShape.meta as Record<string, unknown> | undefined) ?? {};
  const overrides = readColorOverrides(meta);
  const hasOverrides = Object.keys(overrides).length > 0;

  const updateSwatchColor = (sourceHex: string, targetColor: string) => {
    const nextOverrides = { ...overrides };
    if (isTransparentSvgOverride(targetColor)) {
      nextOverrides[sourceHex] = SVG_TRANSPARENT_COLOR;
    } else {
      const normalized = normalizeSvgColor(targetColor);
      if (!normalized) return;
      if (normalized.hex === sourceHex) {
        delete nextOverrides[sourceHex];
      } else {
        nextOverrides[sourceHex] = normalized.hex;
      }
    }
    editor.updateShape({
      id: selectedShape.id,
      type: SVG_SHAPE_TYPE,
      meta: sanitizeSerializableMeta({
        ...meta,
        colorOverrides: Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined,
      }),
    });
    requestCanvasSave();
  };

  const resetAllColors = () => {
    editor.updateShape({
      id: selectedShape.id,
      type: SVG_SHAPE_TYPE,
      meta: sanitizeSerializableMeta({
        ...meta,
        colorOverrides: undefined,
      }),
    });
    requestCanvasSave();
    setOpenSwatchHex(null);
    setOverflowOpen(false);
  };

  const handleCopySvg = async () => {
    try {
      await copySvgToClipboard(getEffectiveSvgText(selectedShape));
      toast.success(t("svgToolbar.copiedSvg"));
    } catch {
      toast.error(t("svgToolbar.copyFailed"));
    }
  };

  const handleExportSvg = () => {
    downloadSvgFile(getEffectiveSvgText(selectedShape), selectedShape.props.name || "vector");
  };

  const handleExportPng = async () => {
    const naturalW =
      typeof meta.naturalWidth === "number" ? meta.naturalWidth : selectedShape.props.w;
    const naturalH =
      typeof meta.naturalHeight === "number" ? meta.naturalHeight : selectedShape.props.h;
    try {
      await downloadSvgAsPng(
        getEffectiveSvgText(selectedShape),
        naturalW,
        naturalH,
        selectedShape.props.name || "vector",
      );
    } catch {
      toast.error(t("floatingToolbar.exportFailed"));
    }
  };

  const buttonClassName =
    "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full bg-transparent px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <TooltipProvider delayDuration={150}>
      <div
        ref={setToolbarElement}
        role="toolbar"
        data-testid="svg-toolbar"
        aria-label={t("svgToolbar.ariaLabel")}
        className="pointer-events-auto fixed z-50 flex w-max max-w-[calc(100vw-16px)] items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-popover/95 px-2 py-1 shadow-lg backdrop-blur-md"
        style={{
          left: position.x,
          top: position.y,
          transform: "translateX(-50%)",
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => {
          if (e.deltaX) e.preventDefault();
          e.stopPropagation();
        }}
      >
        {inlineSwatches.length > 0 && (
          <div className="flex items-center gap-1.5 pl-1 pr-0.5">
            <PaletteIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <fieldset
              className="m-0 flex items-center gap-1 border-0 p-0"
              aria-label={t("svgToolbar.palette")}
            >
              {inlineSwatches.map((swatch) => {
                const overrideVal = overrides[swatch.hex];
                const isTransparent = isTransparentSvgOverride(overrideVal);
                const activeHex = !isTransparent && overrideVal ? overrideVal : swatch.hex;
                const isModified = Boolean(overrideVal);
                const isOpen = openSwatchHex === swatch.hex;
                const tooltipText = isTransparent
                  ? t("svgToolbar.transparentActive")
                  : `${t("svgToolbar.replaceColor")} (${activeHex})`;
                return (
                  <Popover
                    key={swatch.hex}
                    open={isOpen}
                    onOpenChange={(open) => {
                      setOpenSwatchHex(open ? swatch.hex : null);
                      if (open) {
                        setOverflowOpen(false);
                        setHexDraft(isTransparent ? "" : activeHex);
                      }
                    }}
                  >
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            data-testid="svg-color-swatch"
                            data-source-color={swatch.hex}
                            data-transparent={isTransparent ? "true" : undefined}
                            aria-label={`${t("svgToolbar.replaceColor")} ${isTransparent ? t("svgToolbar.transparentActive") : activeHex}`}
                            onClick={() => setHexDraft(isTransparent ? "" : activeHex)}
                            className={`h-5 w-5 shrink-0 overflow-hidden rounded-full border transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                              isModified || isOpen
                                ? "border-foreground ring-2 ring-primary/40"
                                : "border-border/90"
                            }`}
                            style={isTransparent ? undefined : { backgroundColor: activeHex }}
                          >
                            {isTransparent ? <CheckerboardSlash /> : null}
                          </button>
                        </PopoverTrigger>
                      </TooltipTrigger>
                      <TooltipContent side="top">{tooltipText}</TooltipContent>
                    </Tooltip>
                    <PopoverContent
                      data-testid="svg-color-popover"
                      side="bottom"
                      align="start"
                      sideOffset={8}
                      collisionPadding={12}
                      style={{ zIndex: 300 }}
                      className="w-64 rounded-[12px] border border-border/80 bg-popover/95 p-3 text-foreground shadow-xl backdrop-blur-md"
                      onPointerDown={(e) => e.stopPropagation()}
                      onWheel={(e) => e.stopPropagation()}
                      onOpenAutoFocus={(e) => e.preventDefault()}
                    >
                      <SwatchColorEditor
                        swatch={swatch}
                        activeOverride={overrideVal}
                        hexDraft={hexDraft}
                        setHexDraft={setHexDraft}
                        onSelectColor={updateSwatchColor}
                      />
                    </PopoverContent>
                  </Popover>
                );
              })}
              {overflowSwatches.length > 0 && activeOverflowSwatch && (
                <Popover
                  open={overflowOpen}
                  onOpenChange={(open) => {
                    setOverflowOpen(open);
                    if (open) {
                      setOpenSwatchHex(null);
                      const initialSwatch = activeOverflowSwatch;
                      setSelectedOverflowHex(initialSwatch.hex);
                      const ov = overrides[initialSwatch.hex];
                      setHexDraft(isTransparentSvgOverride(ov) ? "" : (ov ?? initialSwatch.hex));
                    }
                  }}
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          data-testid="svg-palette-overflow-trigger"
                          aria-label={t("svgToolbar.moreColors", {
                            count: overflowSwatches.length,
                          })}
                          className={`inline-flex h-5 shrink-0 items-center justify-center rounded-full border px-1.5 text-[10px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            overflowOpen || overflowSwatches.some((s) => Boolean(overrides[s.hex]))
                              ? "border-foreground bg-accent text-foreground ring-2 ring-primary/40"
                              : "border-border/90 bg-muted/70 text-muted-foreground hover:bg-accent/80 hover:text-foreground"
                          }`}
                        >
                          {`+${overflowSwatches.length}`}
                        </button>
                      </PopoverTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      {t("svgToolbar.moreColors", { count: overflowSwatches.length })}
                    </TooltipContent>
                  </Tooltip>
                  <PopoverContent
                    data-testid="svg-overflow-popover"
                    side="bottom"
                    align="start"
                    sideOffset={8}
                    collisionPadding={12}
                    style={{ zIndex: 300 }}
                    className="w-64 rounded-[12px] border border-border/80 bg-popover/95 p-3 text-foreground shadow-xl backdrop-blur-md"
                    onPointerDown={(e) => e.stopPropagation()}
                    onWheel={(e) => e.stopPropagation()}
                    onOpenAutoFocus={(e) => e.preventDefault()}
                  >
                    <p className="mb-2 text-[11px] font-medium text-muted-foreground">
                      {t("svgToolbar.moreColors", { count: overflowSwatches.length })}
                    </p>
                    <div className="mb-2.5 flex flex-wrap items-center gap-1.5 border-b border-border/70 pb-2.5">
                      {overflowSwatches.map((swatch) => {
                        const ov = overrides[swatch.hex];
                        const isTransparent = isTransparentSvgOverride(ov);
                        const color = !isTransparent && ov ? ov : swatch.hex;
                        const isCurrent = activeOverflowSwatch.hex === swatch.hex;
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            data-testid="svg-overflow-swatch"
                            data-source-color={swatch.hex}
                            data-transparent={isTransparent ? "true" : undefined}
                            aria-label={`${t("svgToolbar.replaceColor")} ${isTransparent ? t("svgToolbar.transparentActive") : color}`}
                            onClick={() => {
                              setSelectedOverflowHex(swatch.hex);
                              setHexDraft(isTransparent ? "" : color);
                            }}
                            className={`h-5 w-5 shrink-0 overflow-hidden rounded-full border transition-transform hover:scale-110 ${
                              isCurrent
                                ? "border-foreground ring-2 ring-primary/50"
                                : ov
                                  ? "border-foreground/80"
                                  : "border-border/80"
                            }`}
                            style={isTransparent ? undefined : { backgroundColor: color }}
                          >
                            {isTransparent ? <CheckerboardSlash /> : null}
                          </button>
                        );
                      })}
                    </div>
                    <SwatchColorEditor
                      swatch={activeOverflowSwatch}
                      activeOverride={overrides[activeOverflowSwatch.hex]}
                      hexDraft={hexDraft}
                      setHexDraft={setHexDraft}
                      onSelectColor={updateSwatchColor}
                    />
                  </PopoverContent>
                </Popover>
              )}
            </fieldset>
            {hasOverrides && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    data-testid="svg-reset-colors"
                    aria-label={t("svgToolbar.resetColors")}
                    onClick={resetAllColors}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground"
                  >
                    <ArrowCounterClockwiseIcon className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">{t("svgToolbar.resetColors")}</TooltipContent>
              </Tooltip>
            )}
          </div>
        )}

        <div className="mx-0.5 h-4 w-px bg-border/80" />

        <button
          type="button"
          data-testid="svg-copy-btn"
          onClick={() => void handleCopySvg()}
          className={buttonClassName}
        >
          <CopyIcon className="h-4 w-4" />
          <span>{t("svgToolbar.copySvg")}</span>
        </button>

        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button type="button" data-testid="svg-export-trigger" className={buttonClassName}>
              <DownloadIcon className="h-4 w-4" />
              <span>{t("svgToolbar.export")}</span>
              <CaretDownIcon className="h-3 w-3" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            side="bottom"
            sideOffset={8}
            collisionPadding={8}
            className="z-[300] w-48"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <DropdownMenuItem
              data-testid="svg-export-svg-item"
              onSelect={handleExportSvg}
              className="flex items-center justify-between gap-3"
            >
              <span>{t("svgToolbar.exportSvg")}</span>
              <span className="text-[11px] text-muted-foreground">
                {t("svgToolbar.exportSvgHint")}
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem
              data-testid="svg-export-png-item"
              onSelect={() => void handleExportPng()}
              className="flex items-center justify-between gap-3"
            >
              <span>{t("svgToolbar.exportPng")}</span>
              <span className="text-[11px] text-muted-foreground">
                {t("svgToolbar.exportPngHint")}
              </span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </TooltipProvider>
  );
}
