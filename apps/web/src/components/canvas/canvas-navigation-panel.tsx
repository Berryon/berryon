import { FilesIcon, MapTrifoldIcon, MinusIcon, PlusIcon, StackIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DefaultMinimap,
  PORTRAIT_BREAKPOINT,
  useBreakpoint,
  useEditor,
  useReadonly,
  useValue,
} from "tldraw";
import { hexToHsv, hsvToHex, normalizeHexColor } from "@/lib/canvas-color-utils";
import { isComposingKey } from "@/lib/ime-keyboard";
import { hasOpenRadixOverlay } from "@/lib/overlay-keyboard";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import {
  selectActiveGenerationCount,
  useGenerationTaskStore,
} from "@/stores/use-generation-task-store";
import {
  CANVAS_BACKGROUND_THEMES,
  CUSTOM_CANVAS_BACKGROUND_ID,
  useCanvasBackgroundTheme,
} from "./canvas-background-themes";

const ZOOM_STEP = 1.08;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const ZOOM_PRESETS = [25, 50, 75, 100, 150, 200];

const MINIMAP_STORAGE_KEY = "berryon:minimap-open";

type OpenPanel = "theme" | "zoom" | null;

// Fresh sessions keep the minimap closed; only an explicit earlier opt-in restores it.
function readMinimapOpen() {
  try {
    return localStorage.getItem(MINIMAP_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function persistMinimapOpen(isOpen: boolean) {
  try {
    localStorage.setItem(MINIMAP_STORAGE_KEY, isOpen ? "true" : "false");
  } catch {
    // Ignore storage errors
  }
}

function NavButton({
  title,
  active,
  disabled,
  onClick,
  children,
}: {
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={title}
      title={title}
      aria-pressed={active}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "relative flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-35",
        active ? "bg-background/95 text-foreground" : "hover:bg-accent/85 hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function SaturationValueSurface({
  hue,
  saturation,
  value,
  label,
  onChange,
}: {
  hue: number;
  saturation: number;
  value: number;
  label: string;
  onChange: (saturation: number, value: number) => void;
}) {
  const pick = (element: HTMLElement, clientX: number, clientY: number) => {
    const rect = element.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * 100;
    const v = (1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))) * 100;
    onChange(s, v);
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(saturation)}
      aria-valuetext={`${Math.round(saturation)}%, ${Math.round(value)}%`}
      className="relative h-28 w-full cursor-crosshair touch-none rounded-[8px] border border-border/70 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
      style={{
        backgroundColor: `hsl(${hue} 100% 50%)`,
        backgroundImage:
          "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
      }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        pick(event.currentTarget, event.clientX, event.clientY);
      }}
      onPointerMove={(event) => {
        if (event.buttons !== 1) return;
        pick(event.currentTarget, event.clientX, event.clientY);
      }}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 10 : 2;
        const moves: Record<string, [number, number]> = {
          ArrowLeft: [-step, 0],
          ArrowRight: [step, 0],
          ArrowUp: [0, step],
          ArrowDown: [0, -step],
        };
        const move = moves[event.key];
        if (!move) return;
        event.preventDefault();
        event.stopPropagation();
        onChange(
          Math.max(0, Math.min(100, saturation + move[0])),
          Math.max(0, Math.min(100, value + move[1])),
        );
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
        style={{ left: `${saturation}%`, bottom: `${value}%` }}
      />
    </div>
  );
}

function CanvasBackgroundPicker() {
  const { t } = useTranslation("canvas");
  const { themeId, customHex, setThemeId, setCustomHex } = useCanvasBackgroundTheme();
  const [hsv, setHsv] = useState(() => hexToHsv(customHex) ?? { h: 0, s: 0, v: 12 });
  const [hexDraft, setHexDraft] = useState(customHex);

  const applyHsv = (next: { h: number; s: number; v: number }) => {
    setHsv(next);
    const hex = hsvToHex(next.h, next.s, next.v);
    setHexDraft(hex);
    setCustomHex(hex);
  };

  const commitHexDraft = () => {
    const normalized = normalizeHexColor(hexDraft.startsWith("#") ? hexDraft : `#${hexDraft}`);
    if (!normalized) {
      setHexDraft(customHex);
      return;
    }
    setHexDraft(normalized);
    setHsv(hexToHsv(normalized) ?? hsv);
    setCustomHex(normalized);
  };

  return (
    <div className="w-[248px] space-y-3 rounded-[14px] border border-border/80 bg-popover/90 p-3 shadow-[0_16px_38px_rgba(0,0,0,0.28)] backdrop-blur-xl">
      <p className="text-[12px] font-medium text-foreground">
        {t("workspaceDrawers.background.title")}
      </p>
      <div>
        <p className="mb-1.5 text-[11px] text-muted-foreground">
          {t("workspaceDrawers.background.presets")}
        </p>
        <div className="flex items-center gap-1.5">
          {CANVAS_BACKGROUND_THEMES.map((theme) => {
            const active = theme.id === themeId;
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={active}
                aria-label={t(`backgroundTheme.options.${theme.id}`)}
                title={t(`backgroundTheme.options.${theme.id}`)}
                onClick={() => setThemeId(theme.id)}
                className={cn(
                  "h-8 w-8 rounded-full border transition-[box-shadow,border-color] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-foreground/60 ring-2 ring-foreground/25"
                    : "border-border/80 hover:border-foreground/30",
                )}
                style={{
                  backgroundColor: theme.background,
                  backgroundImage: `radial-gradient(circle at 2px 2px, ${theme.dot} 1px, transparent 0)`,
                  backgroundSize: "7px 7px",
                }}
              />
            );
          })}
          <button
            type="button"
            aria-pressed={themeId === CUSTOM_CANVAS_BACKGROUND_ID}
            aria-label={t("workspaceDrawers.background.custom")}
            title={t("workspaceDrawers.background.custom")}
            onClick={() => setCustomHex(customHex)}
            className={cn(
              "h-8 w-8 rounded-full border transition-[box-shadow,border-color] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
              themeId === CUSTOM_CANVAS_BACKGROUND_ID
                ? "border-foreground/60 ring-2 ring-foreground/25"
                : "border-border/80 hover:border-foreground/30",
            )}
            style={{ backgroundColor: customHex }}
          />
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-[11px] text-muted-foreground">
          {t("workspaceDrawers.background.custom")}
        </p>
        <SaturationValueSurface
          hue={hsv.h}
          saturation={hsv.s}
          value={hsv.v}
          label={t("workspaceDrawers.background.saturation")}
          onChange={(s, v) => applyHsv({ h: hsv.h, s, v })}
        />
        <input
          type="range"
          min={0}
          max={359}
          step={1}
          value={Math.round(hsv.h)}
          aria-label={t("workspaceDrawers.background.hue")}
          onChange={(event) => applyHsv({ ...hsv, h: Number(event.target.value) })}
          className="h-2.5 w-full cursor-pointer appearance-none rounded-full [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-transparent [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
          style={{
            background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
          }}
        />
        <label className="flex h-8 items-center gap-2 rounded-[8px] border border-border/70 bg-background/45 px-2">
          <span
            aria-hidden="true"
            className="h-4 w-4 shrink-0 rounded-full border border-border/70"
            style={{ backgroundColor: customHex }}
          />
          <span className="sr-only">{t("workspaceDrawers.background.hex")}</span>
          <input
            value={hexDraft}
            maxLength={7}
            spellCheck={false}
            onChange={(event) => setHexDraft(event.target.value.toUpperCase())}
            onBlur={commitHexDraft}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (!isComposingKey(event.nativeEvent) && event.key === "Enter") commitHexDraft();
            }}
            className="min-w-0 flex-1 bg-transparent font-mono text-[12px] text-foreground outline-hidden"
          />
        </label>
      </div>
    </div>
  );
}

export function CanvasNavigationPanel() {
  const editor = useEditor();
  const isReadonly = useReadonly();
  const breakpoint = useBreakpoint();
  const { t } = useTranslation("canvas");
  const zoom = useValue("zoom", () => editor.getZoomLevel(), [editor]);
  const isAgentPanelOpen = useAgentStore((state) => state.isOpen);
  const rightDrawer = useCanvasRailStore((state) => state.rightDrawer);
  const toggleRightDrawer = useCanvasRailStore((state) => state.toggleRightDrawer);
  const activeGenerationCount = useGenerationTaskStore(selectActiveGenerationCount);
  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const [isMinimapOpen, setIsMinimapOpen] = useState(readMinimapOpen);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const zoomPercent = `${Math.round(zoom * 100)}%`;

  useEffect(() => {
    if (!openPanel) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpenPanel(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        isComposingKey(event) ||
        event.key !== "Escape" ||
        hasOpenRadixOverlay()
      ) {
        return;
      }
      event.preventDefault();
      setOpenPanel(null);
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
    };
  }, [openPanel]);

  const setZoom = (requestedZoom: number) => {
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, requestedZoom));
    const screenCenter = editor.getViewportScreenCenter();
    const pageCenter = editor.getViewportPageBounds().center;
    editor.setCamera(
      {
        x: -pageCenter.x + screenCenter.x / nextZoom,
        y: -pageCenter.y + screenCenter.y / nextZoom,
        z: nextZoom,
      },
      { animation: { duration: 180 } },
    );
  };

  const setZoomPercentValue = (percent: number) => {
    setZoom(percent / 100);
    setOpenPanel(null);
  };

  const stepZoom = (direction: "in" | "out") => {
    setZoom(direction === "in" ? zoom * ZOOM_STEP : zoom / ZOOM_STEP);
  };

  const zoomToSelection = () => {
    const bounds = editor.getSelectionPageBounds();
    if (!bounds) return;
    editor.zoomToBounds(bounds, { animation: { duration: 220 } });
    setOpenPanel(null);
  };

  const zoomToContent = () => {
    const bounds = editor.getCurrentPageBounds();
    if (!bounds) return;
    editor.zoomToBounds(bounds, { animation: { duration: 220 } });
    setOpenPanel(null);
  };

  const toggleMinimap = () => {
    setIsMinimapOpen((value) => {
      persistMinimapOpen(!value);
      return !value;
    });
  };

  const showNavigation = breakpoint >= PORTRAIT_BREAKPOINT.MOBILE;
  const showMinimap = breakpoint >= PORTRAIT_BREAKPOINT.TABLET;

  return (
    // biome-ignore lint/a11y/useSemanticElements: persistent canvas chrome is a labelled region, never a toolbar
    <div
      ref={rootRef}
      role="region"
      aria-label={t("workspaceDrawers.controls.label")}
      data-canvas-shortcuts={openPanel ? "off" : undefined}
      className={cn(
        "pointer-events-auto absolute bottom-3 z-260 flex items-center gap-1.5 transition-[right] duration-200 ease-out",
        !isReadonly && isAgentPanelOpen && "max-md:hidden",
      )}
      style={{
        right: "calc(var(--right-drawer-inset, 0px) + var(--agent-right-dock-inset, 0px) + 12px)",
      }}
    >
      {showMinimap && isMinimapOpen ? (
        <div className="absolute right-0 bottom-[calc(100%+8px)] overflow-hidden rounded-[12px] border border-border/80 bg-popover/75 p-1 shadow-[0_12px_32px_rgba(0,0,0,0.24)] backdrop-blur-md">
          <div className="[&_.tlui-minimap]:m-0! [&_.tlui-minimap]:h-[120px]! [&_.tlui-minimap]:min-h-[120px]! [&_.tlui-minimap]:w-[180px]! [&_.tlui-minimap__canvas]:h-full! [&_.tlui-minimap__canvas]:w-full!">
            <DefaultMinimap />
          </div>
        </div>
      ) : null}

      {showNavigation && openPanel === "zoom" ? (
        <div
          role="menu"
          className="absolute right-0 bottom-[calc(100%+8px)] min-w-[116px] rounded-[12px] border border-border/80 bg-popover/75 p-1 backdrop-blur-md"
        >
          <div className="space-y-0.5">
            {ZOOM_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setZoomPercentValue(preset)}
                className="flex h-7 w-full items-center rounded-[7px] px-2 text-left text-[12px] text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
              >
                {preset}%
              </button>
            ))}
            <div className="my-1 h-px bg-border/80" />
            <button
              type="button"
              onClick={zoomToSelection}
              className="flex h-7 w-full items-center rounded-[7px] px-2 text-left text-[12px] text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
            >
              {t("nav.fitSelection")}
            </button>
            <button
              type="button"
              onClick={zoomToContent}
              className="flex h-7 w-full items-center rounded-[7px] px-2 text-left text-[12px] text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
            >
              {t("nav.fitAll")}
            </button>
          </div>
        </div>
      ) : null}

      {!isReadonly && showNavigation && openPanel === "theme" ? (
        <div role="dialog" className="absolute right-0 bottom-[calc(100%+8px)]">
          <CanvasBackgroundPicker />
        </div>
      ) : null}

      {showNavigation && (
        <div className="flex h-9 items-center gap-0.5 rounded-full border border-border/80 bg-popover/75 px-1.5 backdrop-blur-md">
          {!isReadonly && (
            <>
              <NavButton
                title={t("workspaceDrawers.controls.background")}
                active={openPanel === "theme"}
                onClick={() => setOpenPanel((value) => (value === "theme" ? null : "theme"))}
              >
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 rounded-full border-[1.5px] border-current"
                />
              </NavButton>
              <NavButton
                title={t("workspaceDrawers.controls.layers")}
                active={rightDrawer === "layers"}
                onClick={() => toggleRightDrawer("layers")}
              >
                <StackIcon size={18} weight="regular" />
              </NavButton>
              <NavButton
                title={
                  activeGenerationCount > 0
                    ? `${t("workspaceDrawers.controls.files")} · ${t("workspaceDrawers.controls.activeTasks", { count: activeGenerationCount })}`
                    : t("workspaceDrawers.controls.files")
                }
                active={rightDrawer === "files"}
                onClick={() => toggleRightDrawer("files")}
              >
                <FilesIcon size={18} weight="regular" />
                {activeGenerationCount > 0 ? (
                  <span className="pointer-events-none absolute -top-1 -right-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-semibold leading-none text-primary-foreground">
                    {activeGenerationCount}
                  </span>
                ) : null}
              </NavButton>
            </>
          )}
          {showMinimap ? (
            <NavButton
              title={t("workspaceDrawers.controls.minimap")}
              active={isMinimapOpen}
              onClick={toggleMinimap}
            >
              <MapTrifoldIcon size={18} weight="regular" />
            </NavButton>
          ) : null}
          <span className="mx-0.5 h-3.5 w-px bg-border/80" aria-hidden="true" />
          <NavButton title={t("nav.zoomOut")} onClick={() => stepZoom("out")}>
            <MinusIcon size={18} weight="regular" />
          </NavButton>
          <button
            type="button"
            title={t("nav.zoomOptions")}
            aria-expanded={openPanel === "zoom"}
            onClick={() => setOpenPanel((value) => (value === "zoom" ? null : "zoom"))}
            className={cn(
              "flex h-7 min-w-[42px] items-center justify-center rounded-full px-2 text-[12px] font-medium tabular-nums transition-colors",
              openPanel === "zoom"
                ? "bg-background/95 text-foreground"
                : "text-foreground/90 hover:bg-accent/85",
            )}
          >
            {zoomPercent}
          </button>
          <NavButton title={t("nav.zoomIn")} onClick={() => stepZoom("in")}>
            <PlusIcon size={18} weight="regular" />
          </NavButton>
        </div>
      )}
    </div>
  );
}
