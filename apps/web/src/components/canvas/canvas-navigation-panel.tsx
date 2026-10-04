import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  CursorIcon,
  HandIcon,
  MapTrifoldIcon,
  MinusIcon,
  PaletteIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DefaultMinimap,
  PORTRAIT_BREAKPOINT,
  useActions,
  useBreakpoint,
  useCanRedo,
  useCanUndo,
  useEditor,
  useReadonly,
  useValue,
} from "tldraw";
import { requestCanvasSave } from "@/lib/canvas-events";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";
import { CANVAS_BACKGROUND_THEMES, useCanvasBackgroundTheme } from "./canvas-background-themes";

const ZOOM_STEP = 1.08;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const ZOOM_PRESETS = [25, 50, 75, 100, 150, 200];

const MINIMAP_STORAGE_KEY = "berryon:minimap-open";

type OpenPanel = "minimap" | "theme" | "zoom" | null;

function getInitialMinimapState(): OpenPanel {
  try {
    const stored = localStorage.getItem(MINIMAP_STORAGE_KEY);
    if (stored === "false") return null;
    return "minimap"; // Default to open
  } catch {
    return "minimap";
  }
}

function persistMinimapState(isOpen: boolean) {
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
      onClick={onClick}
      disabled={disabled}
      className={[
        "flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors disabled:pointer-events-none disabled:opacity-35",
        active ? "bg-background/95 text-foreground" : "hover:bg-accent/85 hover:text-foreground",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

export function CanvasNavigationPanel() {
  const editor = useEditor();
  const actions = useActions();
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  const isReadonly = useReadonly();
  const breakpoint = useBreakpoint();
  const { t } = useTranslation("canvas");
  const currentTool = useValue("currentTool", () => editor.getCurrentToolId(), [editor]);
  const zoom = useValue("zoom", () => editor.getZoomLevel(), [editor]);
  const { themeId, setThemeId } = useCanvasBackgroundTheme();
  const isAgentPanelOpen = useAgentStore((state) => state.isOpen);
  const [openPanel, setOpenPanel] = useState<OpenPanel>(getInitialMinimapState);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const isHandMode = currentTool === "hand";
  const zoomPercent = `${Math.round(zoom * 100)}%`;
  const modeLabel = useMemo(
    () => (isHandMode ? t("nav.switchToSelect") : t("nav.switchToHand")),
    [isHandMode, t],
  );

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpenPanel(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenPanel(null);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const setZoomPercentValue = (percent: number) => {
    const targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, percent / 100));
    editor.zoomToBounds(editor.getViewportPageBounds(), {
      targetZoom,
      animation: { duration: 180 },
    });
    setOpenPanel(null);
  };

  const stepZoom = (direction: "in" | "out") => {
    const nextZoom =
      direction === "in"
        ? Math.min(MAX_ZOOM, zoom * ZOOM_STEP)
        : Math.max(MIN_ZOOM, zoom / ZOOM_STEP);

    const screenCenter = editor.getViewportScreenCenter();
    const pageCenter = editor.screenToPage(screenCenter);
    editor.setCamera(
      {
        x: -pageCenter.x + screenCenter.x / nextZoom,
        y: -pageCenter.y + screenCenter.y / nextZoom,
        z: nextZoom,
      },
      { animation: { duration: 180 } },
    );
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

  const showNavigation = breakpoint >= PORTRAIT_BREAKPOINT.MOBILE;

  return (
    <div
      ref={rootRef}
      className={cn(
        "pointer-events-auto absolute bottom-3 left-2 z-260 flex items-center gap-1.5",
        !isReadonly && isAgentPanelOpen && "max-md:hidden",
      )}
    >
      {breakpoint >= PORTRAIT_BREAKPOINT.TABLET && openPanel === "minimap" ? (
        <div className="absolute bottom-[calc(100%+8px)] left-0 rounded-[12px] border border-border/80 bg-popover/75 backdrop-blur-md p-1">
          <div className="[&_.tlui-minimap]:m-0! [&_.tlui-minimap]:h-[96px]! [&_.tlui-minimap]:min-h-[96px]! [&_.tlui-minimap]:w-[142px]! [&_.tlui-minimap__canvas]:h-full! [&_.tlui-minimap__canvas]:w-full!">
            <DefaultMinimap />
          </div>
        </div>
      ) : null}

      {showNavigation && openPanel === "zoom" ? (
        <div className="absolute bottom-[calc(100%+8px)] left-[44px] min-w-[116px] rounded-[12px] border border-border/80 bg-popover/75 backdrop-blur-md p-1">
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
        <div className="absolute bottom-[calc(100%+8px)] left-0 w-[264px] rounded-[14px] border border-border/80 bg-popover/90 p-2.5 shadow-[0_16px_38px_rgba(0,0,0,0.28)] backdrop-blur-xl">
          <div className="px-1 pb-2">
            <p className="text-[12px] font-medium text-foreground">{t("backgroundTheme.title")}</p>
            <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
              {t("backgroundTheme.description")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {CANVAS_BACKGROUND_THEMES.map((theme) => {
              const active = theme.id === themeId;
              return (
                <button
                  key={theme.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setThemeId(theme.id)}
                  className={[
                    "rounded-[10px] border p-1.5 text-left transition-[border-color,background-color]",
                    active
                      ? "border-foreground/35 bg-accent/80"
                      : "border-border/70 bg-background/45 hover:border-foreground/20 hover:bg-accent/55",
                  ].join(" ")}
                >
                  <span
                    className="block h-11 rounded-[7px] border border-white/6"
                    style={{
                      backgroundColor: theme.background,
                      backgroundImage: `radial-gradient(circle at 2px 2px, ${theme.dot} 1px, transparent 0)`,
                      backgroundPosition: "-2px -2px",
                      backgroundSize: "18px 18px",
                    }}
                  />
                  <span
                    className={[
                      "mt-1.5 block px-0.5 text-[11px]",
                      active ? "text-foreground" : "text-muted-foreground",
                    ].join(" ")}
                  >
                    {t(`backgroundTheme.options.${theme.id}`)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {!isReadonly && (
        <div className="flex h-9 items-center gap-0.5 rounded-full border border-border/80 bg-popover/75 px-1.5 backdrop-blur-md">
          <NavButton
            title={t("nav.undo")}
            disabled={!canUndo}
            onClick={() => {
              actions.undo.onSelect("quick-actions");
              requestCanvasSave();
            }}
          >
            <ArrowCounterClockwiseIcon size={18} />
          </NavButton>
          <NavButton
            title={t("nav.redo")}
            disabled={!canRedo}
            onClick={() => {
              actions.redo.onSelect("quick-actions");
              requestCanvasSave();
            }}
          >
            <ArrowClockwiseIcon size={18} />
          </NavButton>
        </div>
      )}
      {showNavigation && (
        <div className="flex h-9 items-center gap-0.5 rounded-full border border-border/80 bg-popover/75 backdrop-blur-md px-1.5">
          <NavButton
            title={openPanel === "minimap" ? t("nav.closeMap") : t("nav.openMap")}
            active={openPanel === "minimap"}
            onClick={() => {
              setOpenPanel((value) => {
                const next = value === "minimap" ? null : "minimap";
                persistMinimapState(next === "minimap");
                return next;
              });
            }}
          >
            <MapTrifoldIcon size={18} weight="regular" />
          </NavButton>
          {!isReadonly && (
            <NavButton
              title={t("backgroundTheme.trigger")}
              active={openPanel === "theme"}
              onClick={() => setOpenPanel((value) => (value === "theme" ? null : "theme"))}
            >
              <PaletteIcon size={18} weight="regular" />
            </NavButton>
          )}
          <span className="mx-0.5 h-3.5 w-px bg-border/80" aria-hidden="true" />
          <NavButton title={t("nav.zoomOut")} onClick={() => stepZoom("out")}>
            <MinusIcon size={18} weight="regular" />
          </NavButton>
          <button
            type="button"
            title={t("nav.zoomOptions")}
            onClick={() => setOpenPanel((value) => (value === "zoom" ? null : "zoom"))}
            className={`flex h-7 min-w-[42px] items-center justify-center rounded-full px-2 text-[12px] font-medium transition-colors ${
              openPanel === "zoom"
                ? "bg-background/95 text-foreground"
                : "text-foreground/90 hover:bg-accent/85"
            }`}
          >
            {zoomPercent}
          </button>
          <NavButton title={t("nav.zoomIn")} onClick={() => stepZoom("in")}>
            <PlusIcon size={18} weight="regular" />
          </NavButton>
          <span className="mx-0.5 h-3.5 w-px bg-border/80" aria-hidden="true" />
          <NavButton
            title={modeLabel}
            active={isHandMode}
            onClick={() => {
              editor.setCurrentTool(isHandMode ? "select" : "hand");
              editor.focus();
            }}
          >
            {isHandMode ? (
              <HandIcon size={18} weight="regular" />
            ) : (
              <CursorIcon size={18} weight="regular" />
            )}
          </NavButton>
        </div>
      )}
    </div>
  );
}
