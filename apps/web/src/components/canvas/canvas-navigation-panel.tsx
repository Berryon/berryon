import { CursorIcon, HandIcon, MapTrifoldIcon, MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { DefaultMinimap, PORTRAIT_BREAKPOINT, useBreakpoint, useEditor, useValue } from "tldraw";

const ZOOM_STEP = 1.08;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const ZOOM_PRESETS = [25, 50, 75, 100, 150, 200];

const MINIMAP_STORAGE_KEY = "berryon:minimap-open";

type OpenPanel = "minimap" | "zoom" | null;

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
  onClick,
  children,
}: {
  title: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={title}
      title={title}
      onClick={onClick}
      className={[
        "flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors",
        active ? "bg-background/95 text-foreground" : "hover:bg-accent/85 hover:text-foreground",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

export function CanvasNavigationPanel() {
  const editor = useEditor();
  const breakpoint = useBreakpoint();
  const { t } = useTranslation("canvas");
  const currentTool = useValue("currentTool", () => editor.getCurrentToolId(), [editor]);
  const zoom = useValue("zoom", () => editor.getZoomLevel(), [editor]);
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

  if (breakpoint < PORTRAIT_BREAKPOINT.MOBILE) {
    return null;
  }

  return (
    <div ref={rootRef} className="pointer-events-auto absolute bottom-3 left-2 z-[260]">
      {breakpoint >= PORTRAIT_BREAKPOINT.TABLET && openPanel === "minimap" ? (
        <div className="absolute bottom-[calc(100%+8px)] left-0 rounded-[12px] border border-border/80 bg-popover/75 backdrop-blur-md p-1">
          <div className="[&_.tlui-minimap]:!m-0 [&_.tlui-minimap]:!h-[96px] [&_.tlui-minimap]:!min-h-[96px] [&_.tlui-minimap]:!w-[142px] [&_.tlui-minimap__canvas]:!h-full [&_.tlui-minimap__canvas]:!w-full">
            <DefaultMinimap />
          </div>
        </div>
      ) : null}

      {openPanel === "zoom" ? (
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
          onClick={() => editor.setCurrentTool(isHandMode ? "select" : "hand")}
        >
          {isHandMode ? (
            <HandIcon size={18} weight="regular" />
          ) : (
            <CursorIcon size={18} weight="regular" />
          )}
        </NavButton>
      </div>
    </div>
  );
}
