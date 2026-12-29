import { MapTrifoldIcon } from "@phosphor-icons/react";
import { MiniMap, useReactFlow, useStore } from "@xyflow/react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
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
} from "@/components/canvas/canvas-navigation-parts";

const ZOOM_STEP = 1.2;
const SMOOTH = { duration: 180 };

export interface NodeFlowZoomProps {
  onFit: (nodeIds?: string[]) => void;
  selectedIds: string[];
  snapToGrid?: boolean;
  onToggleSnap?: () => void;
  showEdges?: boolean;
  onToggleEdges?: () => void;
  onTidy?: () => void;
  hiddenOnPhone: boolean;
}

export function NodeFlowZoom(props: NodeFlowZoomProps) {
  const { t } = useTranslation(["nodeFlow", "canvas"]);
  const graph = useReactFlow();
  const zoom = useStore((state) => state.transform[2]);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [minimapOpen, toggleMinimap] = useMinimapOpen();
  const close = useCallback(() => setMenuOpen(false), []);
  useDismissNavPanel(rootRef, menuOpen, close);
  const pick = (action: () => void) => () => {
    action();
    close();
  };
  return (
    <CanvasNavigationRegion
      ref={rootRef}
      label={t("canvas:workspaceDrawers.controls.label")}
      hiddenOnPhone={props.hiddenOnPhone}
      ownsShortcuts={menuOpen}
    >
      {minimapOpen && !menuOpen ? (
        <div className="max-md:hidden">
          <CanvasMinimapFrame>
            <MiniMap
              pannable
              zoomable
              className="static! m-0!"
              style={{ width: 180, height: 120 }}
              bgColor="transparent"
              nodeColor="hsl(var(--muted-foreground) / 0.45)"
              nodeStrokeColor="transparent"
              nodeBorderRadius={6}
              maskColor="hsl(var(--background) / 0.55)"
              maskStrokeColor="hsl(var(--foreground) / 0.5)"
              ariaLabel={t("canvas:workspaceDrawers.controls.minimap")}
              onClick={(_event, position) => {
                void graph.setCenter(position.x, position.y, { zoom, ...SMOOTH });
              }}
            />
          </CanvasMinimapFrame>
        </div>
      ) : null}
      {menuOpen ? (
        <ZoomMenu>
          <ZoomMenuItem onClick={pick(() => props.onFit())}>{t("canvas:nav.fitAll")}</ZoomMenuItem>
          {props.selectedIds.length > 0 ? (
            <ZoomMenuItem onClick={pick(() => props.onFit(props.selectedIds))}>
              {t("canvas:nav.fitSelection")}
            </ZoomMenuItem>
          ) : null}
          <ZoomMenuItem onClick={pick(() => void graph.zoomTo(1, SMOOTH))}>100%</ZoomMenuItem>
          {props.onToggleSnap || props.onToggleEdges ? <ZoomMenuDivider /> : null}
          {props.onTidy ? (
            <ZoomMenuItem onClick={pick(props.onTidy)}>{t("context.tidy")}</ZoomMenuItem>
          ) : null}
          {props.onToggleSnap ? (
            <ZoomMenuItem checked={props.snapToGrid} onClick={pick(props.onToggleSnap)}>
              {t("workbench.snap")}
            </ZoomMenuItem>
          ) : null}
          {props.onToggleEdges ? (
            <ZoomMenuItem checked={props.showEdges} onClick={pick(props.onToggleEdges)}>
              {t("workbench.connections")}
            </ZoomMenuItem>
          ) : null}
        </ZoomMenu>
      ) : null}
      <CanvasNavigationPill>
        <span className="flex items-center max-md:hidden">
          <NavButton
            title={t("canvas:workspaceDrawers.controls.minimap")}
            active={minimapOpen}
            onClick={toggleMinimap}
          >
            <MapTrifoldIcon size={18} weight="regular" />
          </NavButton>
          <span className="mx-0.5 h-3.5 w-px bg-border/80" aria-hidden="true" />
        </span>
        <ZoomStepper
          percent={`${Math.round(zoom * 100)}%`}
          menuOpen={menuOpen}
          onToggleMenu={() => setMenuOpen((open) => !open)}
          onStep={(direction) => {
            void graph.zoomTo(direction === "in" ? zoom * ZOOM_STEP : zoom / ZOOM_STEP, SMOOTH);
          }}
        />
      </CanvasNavigationPill>
    </CanvasNavigationRegion>
  );
}
