/**
 * Panel state for the node canvas chrome.
 *
 * Regions: the LEFT dock (one panel at a time, next to the rail), the BOTTOM film dock (a
 * collapsed bar or a drawer with one active tab), one top-right popover or the shortcuts
 * dialog, and the right-hand Flow Agent drawer when that feature is enabled. A single reducer
 * owns every open/close so no two surfaces can claim the same region. Escape inside a surface
 * dispatches that surface's close event.
 */

export const NODE_FLOW_LEFT_PANELS = [
  "add",
  "search",
  "assets",
  "templates",
  "history",
  "playlist",
] as const;
export type NodeFlowLeftPanel = (typeof NODE_FLOW_LEFT_PANELS)[number];
/** Left panels that have a rail button; the legacy playlist editor opens from its node. */
export type NodeFlowRailPanel = Exclude<NodeFlowLeftPanel, "playlist">;

export const NODE_FLOW_FILM_TABS = ["timeline", "storyboard", "voiceover", "consistency"] as const;
export type NodeFlowFilmTab = (typeof NODE_FLOW_FILM_TABS)[number];

export type NodeFlowChromePopover = "tasks" | "shortcuts";

export interface NodeFlowChromeState {
  left: NodeFlowLeftPanel | null;
  /** Legacy playlist editor target; set exactly when `left === "playlist"`. */
  playlistId: string | null;
  filmOpen: boolean;
  filmTab: NodeFlowFilmTab;
  popover: NodeFlowChromePopover | null;
  agentOpen: boolean;
  /** Locked canvas or reference picking: the left dock, agent and popovers stay closed. */
  disabled: boolean;
}

export type NodeFlowChromeEvent =
  | { type: "toggle-left"; panel: NodeFlowRailPanel }
  | { type: "open-left"; panel: NodeFlowRailPanel }
  | { type: "open-playlist"; playlistId: string }
  /** Without `panel` any left panel closes; with it only that panel does. */
  | { type: "close-left"; panel?: NodeFlowLeftPanel }
  | { type: "toggle-film" }
  | { type: "open-film"; tab?: NodeFlowFilmTab }
  | { type: "close-film" }
  | { type: "select-tab"; tab: NodeFlowFilmTab }
  | { type: "toggle-popover"; popover: NodeFlowChromePopover }
  | { type: "close-popover"; popover?: NodeFlowChromePopover }
  | { type: "toggle-agent" }
  | { type: "close-agent" }
  | { type: "set-disabled"; disabled: boolean };

export const INITIAL_NODE_FLOW_CHROME_STATE: NodeFlowChromeState = {
  left: null,
  playlistId: null,
  filmOpen: false,
  filmTab: "timeline",
  popover: null,
  agentOpen: false,
  disabled: false,
};

function closeLeft(state: NodeFlowChromeState): NodeFlowChromeState {
  return { ...state, left: null, playlistId: null };
}

function openLeft(
  state: NodeFlowChromeState,
  left: NodeFlowLeftPanel,
  playlistId: string | null,
): NodeFlowChromeState {
  if (state.disabled) return state;
  // The left dock and the agent drawer would leave too little canvas between them.
  return { ...state, left, playlistId, agentOpen: false, popover: null };
}

export function reduceNodeFlowChrome(
  state: NodeFlowChromeState,
  event: NodeFlowChromeEvent,
): NodeFlowChromeState {
  switch (event.type) {
    case "toggle-left":
      return state.left === event.panel ? closeLeft(state) : openLeft(state, event.panel, null);
    case "open-left":
      return state.left === event.panel ? state : openLeft(state, event.panel, null);
    case "open-playlist":
      return openLeft(state, "playlist", event.playlistId);
    case "close-left":
      if (state.left === null || (event.panel && state.left !== event.panel)) return state;
      return closeLeft(state);
    case "toggle-film":
      return { ...state, filmOpen: !state.filmOpen, popover: null };
    case "open-film":
      return { ...state, filmOpen: true, filmTab: event.tab ?? state.filmTab, popover: null };
    case "close-film":
      return state.filmOpen ? { ...state, filmOpen: false } : state;
    case "select-tab":
      return state.filmTab === event.tab ? state : { ...state, filmTab: event.tab };
    case "toggle-popover": {
      if (state.popover === event.popover) return { ...state, popover: null };
      // The tasks popover holds batch controls that act on the canvas; keep it out while locked.
      if (state.disabled && event.popover === "tasks") return state;
      // The tasks popover drops down along the right edge where the agent drawer docks.
      const agentOpen = event.popover === "tasks" ? false : state.agentOpen;
      return { ...state, popover: event.popover, agentOpen };
    }
    case "close-popover":
      if (state.popover === null || (event.popover && state.popover !== event.popover))
        return state;
      return { ...state, popover: null };
    case "toggle-agent":
      if (state.agentOpen) return { ...state, agentOpen: false };
      if (state.disabled) return state;
      return { ...closeLeft(state), agentOpen: true, popover: null };
    case "close-agent":
      return state.agentOpen ? { ...state, agentOpen: false } : state;
    case "set-disabled":
      if (state.disabled === event.disabled) return state;
      if (!event.disabled) return { ...state, disabled: false };
      return {
        ...closeLeft(state),
        agentOpen: false,
        popover: state.popover === "tasks" ? null : state.popover,
        disabled: true,
      };
  }
}
