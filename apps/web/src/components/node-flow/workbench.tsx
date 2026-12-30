import { FilmSlateIcon, PaletteIcon } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AgentLauncherPill } from "@/components/canvas/canvas-agent-launcher-pill";
import {
  TopBarEnd,
  TopBarPill,
  TopBarStart,
  TopBarToggle,
} from "@/components/canvas/canvas-top-bar-parts";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import type { AgentPanelSide } from "@/stores/agent-panel-layout";
import { NodeFlowProjectMenu, type NodeFlowProjectMenuProps } from "./workbench-project-menu";
import { NodeFlowToolbar, type NodeFlowToolbarProps } from "./workbench-toolbar";
import { NodeFlowZoom, type NodeFlowZoomProps } from "./workbench-zoom";

export interface NodeFlowWorkbenchProps {
  menu: NodeFlowProjectMenuProps;
  toolbar: Omit<NodeFlowToolbarProps, "hiddenOnPhone">;
  zoom: Omit<NodeFlowZoomProps, "hiddenOnPhone">;
  agentOpen: boolean;
  agentSide: AgentPanelSide;
  agentWorking: boolean;
  onOpenAgent: () => void;
  assetsOpen: boolean;
  panelDocked: boolean;
  assetsDisabled: boolean;
  onToggleAssets: () => void;
  tasks: ReactNode;
  /** Present once at least one video is ready and the film editor is available. */
  onOpenFilm?: () => void;
  comments: ReactNode;
  commentsOpen: boolean;
  share: ReactNode;
  /** While a reference is being picked only navigation stays on screen. */
  picking: boolean;
}

export function NodeFlowWorkbench(props: NodeFlowWorkbenchProps) {
  const { t } = useTranslation("nodeFlow");
  const hiddenOnPhone = props.agentOpen || props.panelDocked || props.commentsOpen;
  const embedded = props.agentOpen && props.agentSide === "left";
  return (
    <>
      {props.picking ? null : (
        <OverlayLayer.Provider value={300}>
          <TopBarStart hiddenOnPhone={hiddenOnPhone}>
            {embedded ? null : (
              <div className="pointer-events-auto flex min-w-0 shrink items-center">
                <NodeFlowProjectMenu {...props.menu} variant="floating" />
              </div>
            )}
            <TopBarPill>
              <TopBarToggle
                label={t("workbench.assets")}
                icon={PaletteIcon}
                active={props.assetsOpen}
                disabled={props.assetsDisabled}
                onClick={props.onToggleAssets}
              />
            </TopBarPill>
          </TopBarStart>
          <TopBarEnd hiddenOnPhone={hiddenOnPhone}>
            {props.tasks}
            {props.onOpenFilm ? (
              <TopBarPill>
                <TopBarToggle
                  label={t("film.title")}
                  icon={FilmSlateIcon}
                  active={false}
                  onClick={props.onOpenFilm}
                />
              </TopBarPill>
            ) : null}
            {props.comments}
            {props.share}
          </TopBarEnd>
        </OverlayLayer.Provider>
      )}
      {props.picking ? null : <NodeFlowToolbar {...props.toolbar} hiddenOnPhone={hiddenOnPhone} />}
      <NodeFlowZoom {...props.zoom} hiddenOnPhone={hiddenOnPhone} />
      {props.agentOpen ? null : (
        <div className={hiddenOnPhone ? "contents max-md:hidden" : "contents"}>
          <NodeFlowAgentLauncher
            side={props.agentSide}
            working={props.agentWorking}
            onOpen={props.onOpenAgent}
          />
        </div>
      )}
    </>
  );
}

/** Mounted only while the panel is closed, so work that ends here ended out of view. */
function NodeFlowAgentLauncher({
  side,
  working,
  onOpen,
}: {
  side: AgentPanelSide;
  working: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation(["nodeFlow", "canvas"]);
  const [done, setDone] = useState(false);
  const wasWorking = useRef(working);
  useEffect(() => {
    if (wasWorking.current !== working) setDone(!working);
    wasWorking.current = working;
  }, [working]);
  if (working)
    return (
      <AgentLauncherPill
        state="working"
        side={side}
        label={t("canvas:chat.launcher.thinking")}
        onOpen={onOpen}
      />
    );
  return (
    <AgentLauncherPill
      state={done ? "done" : "idle"}
      side={side}
      label={done ? t("canvas:chat.launcher.replied") : t("workbench.askAgent")}
      onOpen={onOpen}
    />
  );
}
