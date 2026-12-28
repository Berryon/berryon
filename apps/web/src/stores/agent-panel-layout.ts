export const AGENT_PANEL_DEFAULT_WIDTH = 400;
export const AGENT_PANEL_MIN_WIDTH = 320;
export const AGENT_PANEL_MAX_WIDTH = 720;
export const AGENT_PANEL_MAXIMIZED_MAX_WIDTH = 960;
export const AGENT_PANEL_MIN_CANVAS_WIDTH = 320;

export type AgentPanelSide = "left" | "right";

const AGENT_PANEL_WIDTH_STORAGE_KEY = "berryon-agent-panel-width";
const AGENT_PANEL_SIDE_STORAGE_KEY = "berryon-agent-panel-side";

function getViewportWidth(): number | undefined {
  if (typeof window === "undefined") return undefined;
  return window.innerWidth;
}

function getAgentPanelViewportMax(viewportWidth = getViewportWidth()): number {
  if (!viewportWidth || viewportWidth <= 0) return AGENT_PANEL_MAX_WIDTH;
  if (viewportWidth < AGENT_PANEL_MIN_WIDTH) return viewportWidth;

  const widthWithCanvasReserve = viewportWidth - AGENT_PANEL_MIN_CANVAS_WIDTH;
  if (widthWithCanvasReserve < AGENT_PANEL_MIN_WIDTH) return viewportWidth;
  return Math.min(AGENT_PANEL_MAX_WIDTH, widthWithCanvasReserve);
}

export function clampAgentPanelWidth(width: number, viewportWidth = getViewportWidth()): number {
  const maxWidth = getAgentPanelViewportMax(viewportWidth);
  const minWidth = Math.min(AGENT_PANEL_MIN_WIDTH, maxWidth);
  const safeWidth = Number.isFinite(width) ? width : AGENT_PANEL_DEFAULT_WIDTH;
  return Math.round(Math.min(Math.max(safeWidth, minWidth), maxWidth));
}

export function readPersistedAgentPanelWidth(): number {
  if (typeof window === "undefined") return AGENT_PANEL_DEFAULT_WIDTH;
  try {
    const raw = window.localStorage.getItem(AGENT_PANEL_WIDTH_STORAGE_KEY);
    return raw
      ? clampAgentPanelWidth(Number(raw))
      : clampAgentPanelWidth(AGENT_PANEL_DEFAULT_WIDTH);
  } catch {
    return clampAgentPanelWidth(AGENT_PANEL_DEFAULT_WIDTH);
  }
}

export function persistAgentPanelWidth(width: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AGENT_PANEL_WIDTH_STORAGE_KEY, String(width));
  } catch {
    // Storage failure should not block resizing for this session.
  }
}

export function readPersistedAgentPanelSide(): AgentPanelSide {
  if (typeof window === "undefined") return "left";
  try {
    return window.localStorage.getItem(AGENT_PANEL_SIDE_STORAGE_KEY) === "right" ? "right" : "left";
  } catch {
    return "left";
  }
}

export function persistAgentPanelSide(side: AgentPanelSide): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AGENT_PANEL_SIDE_STORAGE_KEY, side);
  } catch {
    // Storage failure should not block dock switching for this session.
  }
}

export function getEffectiveAgentPanelWidth(
  width: number,
  maximized: boolean,
  viewportWidth: number,
): number {
  return maximized ? Math.min(AGENT_PANEL_MAXIMIZED_MAX_WIDTH, viewportWidth - 24) : width;
}

/** Width the docked Agent panel covers on a viewport of `viewportWidth` pixels. */
export function getAgentPanelInset(isOpen: boolean, width: number, viewportWidth: number): number {
  return isOpen ? Math.min(width, viewportWidth) : 0;
}
