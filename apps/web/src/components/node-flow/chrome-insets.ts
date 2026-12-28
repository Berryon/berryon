import type { CSSProperties } from "react";
import {
  AGENT_PANEL_MAXIMIZED_MAX_WIDTH,
  AGENT_PANEL_MIN_CANVAS_WIDTH,
  type AgentPanelSide,
} from "@/stores/agent-panel-layout";
import { isNodeFlowDockedPanel, type NodeFlowLeftPanel } from "./chrome-state";

export const NODE_FLOW_DOCK_MIN_WIDTH = 768;
export const NODE_FLOW_LEFT_PANEL_WIDTH = 360;
const TOOLBAR_AND_ZOOM_WIDTH = 650;
const LABELLED_TOOLBAR_WIDTH = 980;

export interface NodeFlowInsetsInput {
  viewportWidth: number;
  agentOpen: boolean;
  agentWidth: number;
  agentMaximized: boolean;
  agentSide: AgentPanelSide;
  left: NodeFlowLeftPanel | null;
}

export interface NodeFlowInsets {
  agentLeft: number;
  agentRight: number;
  resource: number;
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
}: NodeFlowInsetsInput): NodeFlowInsets {
  const docks = viewportWidth >= NODE_FLOW_DOCK_MIN_WIDTH;
  const width = agentMaximized
    ? Math.min(AGENT_PANEL_MAXIMIZED_MAX_WIDTH, viewportWidth - 24)
    : Math.min(agentWidth, viewportWidth);
  const agent = docks && agentOpen ? width : 0;
  const resource = docks && isNodeFlowDockedPanel(left) ? NODE_FLOW_LEFT_PANEL_WIDTH : 0;
  const stage = Math.max(0, viewportWidth - agent - resource);
  return {
    agentLeft: agentSide === "left" ? agent : 0,
    agentRight: agentSide === "right" ? agent : 0,
    resource,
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
  } as CSSProperties;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function visibleShare(
  content: Box,
  view: { x: number; y: number; zoom: number },
  size: { width: number; height: number },
) {
  const overlap = (start: number, length: number, extent: number) =>
    Math.max(0, Math.min(extent, start + length) - Math.max(0, start)) / Math.max(1, length);
  return (
    overlap(content.x * view.zoom + view.x, content.width * view.zoom, size.width) *
    overlap(content.y * view.zoom + view.y, content.height * view.zoom, size.height)
  );
}

export function shouldRefitSavedView(input: {
  content: Box;
  view: { x: number; y: number; zoom: number };
  window: { width: number; height: number };
  stageWidth: number;
}) {
  if (input.window.width < NODE_FLOW_DOCK_MIN_WIDTH) return true;
  const before = visibleShare(input.content, input.view, input.window);
  const now = visibleShare(input.content, input.view, {
    width: input.stageWidth,
    height: input.window.height,
  });
  const wasOverview = before > 0.6;
  return now === 0 || (wasOverview && now < before * 0.85);
}

export const NODE_FLOW_FIT_PADDING = {
  top: "104px",
  bottom: "92px",
  left: "40px",
  right: "40px",
} as const;
