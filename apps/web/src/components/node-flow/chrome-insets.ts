import type { CSSProperties } from "react";
import {
  AGENT_PANEL_MAXIMIZED_MAX_WIDTH,
  AGENT_PANEL_MIN_CANVAS_WIDTH,
  type AgentPanelSide,
} from "@/stores/agent-panel-layout";
import { RIGHT_DRAWER_WIDTH } from "@/stores/use-canvas-rail-store";
import { isNodeFlowDockedPanel, type NodeFlowLeftPanel } from "./chrome-state";

export const NODE_FLOW_DOCK_MIN_WIDTH = 768;
export const NODE_FLOW_LEFT_PANEL_WIDTH = 360;
const TOOLBAR_AND_ZOOM_WIDTH = 730;
const LABELLED_TOOLBAR_WIDTH = 1_040;

export interface NodeFlowInsetsInput {
  viewportWidth: number;
  agentOpen: boolean;
  agentWidth: number;
  agentMaximized: boolean;
  agentSide: AgentPanelSide;
  left: NodeFlowLeftPanel | null;
  comments?: boolean;
}

export interface NodeFlowInsets {
  agentLeft: number;
  agentRight: number;
  resource: number;
  drawer: number;
  stage: number;
  stacked: boolean;
  labelled: boolean;
}

export function getNodeFlowInsets({
  viewportWidth,
  agentOpen,
  agentWidth,
  agentMaximized,
  agentSide,
  left,
  comments = false,
}: NodeFlowInsetsInput): NodeFlowInsets {
  const docks = viewportWidth >= NODE_FLOW_DOCK_MIN_WIDTH;
  const width = agentMaximized
    ? Math.min(AGENT_PANEL_MAXIMIZED_MAX_WIDTH, viewportWidth - 24)
    : Math.min(agentWidth, viewportWidth);
  const agent = docks && agentOpen ? width : 0;
  const resource = docks && isNodeFlowDockedPanel(left) ? NODE_FLOW_LEFT_PANEL_WIDTH : 0;
  const drawer = docks && comments ? RIGHT_DRAWER_WIDTH : 0;
  const stage = Math.max(0, viewportWidth - agent - resource - drawer);
  return {
    agentLeft: agentSide === "left" ? agent : 0,
    agentRight: agentSide === "right" ? agent : 0,
    resource,
    drawer,
    stage,
    stacked: stage < TOOLBAR_AND_ZOOM_WIDTH,
    labelled: stage >= LABELLED_TOOLBAR_WIDTH,
  };
}

export function isNodeFlowChromeTight(
  input: Pick<NodeFlowInsetsInput, "viewportWidth" | "agentWidth" | "agentMaximized">,
) {
  const both = getNodeFlowInsets({ ...input, agentOpen: true, agentSide: "left", left: "assets" });
  return (
    input.viewportWidth < NODE_FLOW_DOCK_MIN_WIDTH || both.stage < AGENT_PANEL_MIN_CANVAS_WIDTH
  );
}

export function nodeFlowInsetStyle(insets: NodeFlowInsets): CSSProperties {
  return {
    "--agent-dock-inset": `${insets.agentLeft}px`,
    "--agent-right-dock-inset": `${insets.agentRight}px`,
    "--left-resource-inset": `${insets.resource}px`,
    "--right-drawer-inset": `${insets.drawer}px`,
  } as CSSProperties;
}

export const NODE_FLOW_FIT_PADDING = {
  top: "104px",
  bottom: "92px",
  left: "40px",
  right: "40px",
} as const;
