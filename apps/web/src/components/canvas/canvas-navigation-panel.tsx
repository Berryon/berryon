import { FilesIcon, MapTrifoldIcon, StackIcon } from "@phosphor-icons/react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DefaultMinimap,
  PORTRAIT_BREAKPOINT,
  useBreakpoint,
  useEditor,
  useReadonly,
  useValue,
} from "tldraw";
import { useAgentStore } from "@/stores/use-agent-store";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import {
  selectActiveGenerationCount,
  useGenerationTaskStore,
} from "@/stores/use-generation-task-store";
import { CanvasBackgroundPicker } from "./canvas-background-picker";
import {
  CanvasMinimapFrame,
  CanvasNavigationPill,
  CanvasNavigationRegion,
  NavButton,
  useDismissNavPanel,
  useMinimapOpen,
  ZoomMenu,
  ZoomMenuDivider,
  ZoomMenuItem,
  ZoomStepper,
} from "./canvas-navigation-parts";

const ZOOM_STEP = 1.08;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const ZOOM_PRESETS = [25, 50, 75, 100, 150, 200];

type OpenPanel = "theme" | "zoom" | null;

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
  const [isMinimapOpen, toggleMinimap] = useMinimapOpen();
  const rootRef = useRef<HTMLDivElement | null>(null);

  const zoomPercent = `${Math.round(zoom * 100)}%`;

  const closePanel = useCallback(() => setOpenPanel(null), []);
  useDismissNavPanel(rootRef, openPanel !== null, closePanel);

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

  const showNavigation = breakpoint >= PORTRAIT_BREAKPOINT.MOBILE;
  const showMinimap = breakpoint >= PORTRAIT_BREAKPOINT.TABLET;

  return (
    <CanvasNavigationRegion
      ref={rootRef}
      label={t("workspaceDrawers.controls.label")}
      hiddenOnPhone={!isReadonly && isAgentPanelOpen}
      ownsShortcuts={openPanel !== null}
    >
      {showMinimap && isMinimapOpen ? (
        <CanvasMinimapFrame>
          <div className="[&_.tlui-minimap]:m-0! [&_.tlui-minimap]:h-[120px]! [&_.tlui-minimap]:min-h-[120px]! [&_.tlui-minimap]:w-[180px]! [&_.tlui-minimap__canvas]:h-full! [&_.tlui-minimap__canvas]:w-full!">
            <DefaultMinimap />
          </div>
        </CanvasMinimapFrame>
      ) : null}

      {showNavigation && openPanel === "zoom" ? (
        <ZoomMenu>
          {ZOOM_PRESETS.map((preset) => (
            <ZoomMenuItem key={preset} onClick={() => setZoomPercentValue(preset)}>
              {preset}%
            </ZoomMenuItem>
          ))}
          <ZoomMenuDivider />
          <ZoomMenuItem onClick={zoomToSelection}>{t("nav.fitSelection")}</ZoomMenuItem>
          <ZoomMenuItem onClick={zoomToContent}>{t("nav.fitAll")}</ZoomMenuItem>
        </ZoomMenu>
      ) : null}

      {!isReadonly && showNavigation && openPanel === "theme" ? (
        <div role="dialog" className="absolute right-0 bottom-[calc(100%+8px)]">
          <CanvasBackgroundPicker />
        </div>
      ) : null}

      {showNavigation && (
        <CanvasNavigationPill>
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
          <ZoomStepper
            percent={zoomPercent}
            menuOpen={openPanel === "zoom"}
            onToggleMenu={() => setOpenPanel((value) => (value === "zoom" ? null : "zoom"))}
            onStep={stepZoom}
          />
        </CanvasNavigationPill>
      )}
    </CanvasNavigationRegion>
  );
}
