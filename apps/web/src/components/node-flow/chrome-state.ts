export const NODE_FLOW_LEFT_PANELS = ["assets", "search", "playlist"] as const;
export type NodeFlowLeftPanel = (typeof NODE_FLOW_LEFT_PANELS)[number];
export type NodeFlowChromePopover = "tasks" | "shortcuts";

export interface NodeFlowChromeState {
  left: NodeFlowLeftPanel | null;
  /** Legacy playlist editor target; set exactly when `left === "playlist"`. */
  playlistId: string | null;
  popover: NodeFlowChromePopover | null;
  agentOpen: boolean;
  commentsOpen: boolean;
  filmOpen: boolean;
  /** The window cannot hold the Agent, a docked panel and a usable canvas side by side. */
  tight: boolean;
  /** Locked canvas or reference picking: docked panels, tasks and the film editor stay closed. */
  disabled: boolean;
}

export type NodeFlowChromeEvent =
  | { type: "toggle-left"; panel: "assets" | "search" }
  | { type: "open-left"; panel: "assets" | "search" }
  | { type: "open-playlist"; playlistId: string }
  /** Without `panel` any left panel closes; with it only that panel does. */
  | { type: "close-left"; panel?: NodeFlowLeftPanel }
  | { type: "toggle-popover"; popover: NodeFlowChromePopover }
  | { type: "close-popover"; popover?: NodeFlowChromePopover }
  | { type: "toggle-agent" }
  | { type: "open-agent" }
  | { type: "close-agent" }
  | { type: "toggle-comments" }
  | { type: "open-comments" }
  | { type: "close-comments" }
  | { type: "open-film" }
  | { type: "close-film" }
  | { type: "set-tight"; tight: boolean }
  | { type: "set-disabled"; disabled: boolean };

export const INITIAL_NODE_FLOW_CHROME_STATE: NodeFlowChromeState = {
  left: null,
  playlistId: null,
  popover: null,
  agentOpen: true,
  commentsOpen: false,
  filmOpen: false,
  tight: false,
  disabled: false,
};

export function isNodeFlowDockedPanel(left: NodeFlowLeftPanel | null) {
  return left === "assets" || left === "playlist";
}

function closeLeft(state: NodeFlowChromeState): NodeFlowChromeState {
  return state.left === null ? state : { ...state, left: null, playlistId: null };
}

function openLeft(
  state: NodeFlowChromeState,
  left: NodeFlowLeftPanel,
  playlistId: string | null,
): NodeFlowChromeState {
  if (state.disabled) return state;
  const docked = isNodeFlowDockedPanel(left);
  const agentOpen = state.agentOpen && !(state.tight && docked);
  const commentsOpen = state.commentsOpen && !docked;
  return { ...state, left, playlistId, agentOpen, commentsOpen, popover: null };
}

function openAgent(state: NodeFlowChromeState): NodeFlowChromeState {
  if (state.agentOpen) return state;
  const next = state.tight && isNodeFlowDockedPanel(state.left) ? closeLeft(state) : state;
  return { ...next, agentOpen: true, commentsOpen: state.commentsOpen && !state.tight };
}

function openComments(state: NodeFlowChromeState): NodeFlowChromeState {
  if (state.commentsOpen || state.filmOpen) return state;
  const next = isNodeFlowDockedPanel(state.left) ? closeLeft(state) : state;
  return { ...next, commentsOpen: true, agentOpen: state.agentOpen && !state.tight, popover: null };
}

function closeComments(state: NodeFlowChromeState): NodeFlowChromeState {
  return state.commentsOpen ? { ...state, commentsOpen: false } : state;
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
      return event.panel && state.left !== event.panel ? state : closeLeft(state);
    case "toggle-popover":
      if (state.popover === event.popover) return { ...state, popover: null };
      if (state.disabled && event.popover === "tasks") return state;
      return { ...state, popover: event.popover };
    case "close-popover":
      if (state.popover === null || (event.popover && state.popover !== event.popover))
        return state;
      return { ...state, popover: null };
    case "toggle-agent":
      return state.agentOpen ? { ...state, agentOpen: false } : openAgent(state);
    case "open-agent":
      return openAgent(state);
    case "close-agent":
      return state.agentOpen ? { ...state, agentOpen: false } : state;
    case "toggle-comments":
      return state.commentsOpen ? closeComments(state) : openComments(state);
    case "open-comments":
      return openComments(state);
    case "close-comments":
      return closeComments(state);
    case "open-film":
      return state.disabled || state.filmOpen
        ? state
        : { ...state, filmOpen: true, commentsOpen: false, popover: null };
    case "close-film":
      return state.filmOpen ? { ...state, filmOpen: false } : state;
    case "set-tight": {
      if (state.tight === event.tight) return state;
      const next = {
        ...state,
        tight: event.tight,
        commentsOpen: state.commentsOpen && !(event.tight && state.agentOpen),
      };
      return event.tight && state.agentOpen && isNodeFlowDockedPanel(state.left)
        ? closeLeft(next)
        : next;
    }
    case "set-disabled":
      if (state.disabled === event.disabled) return state;
      if (!event.disabled) return { ...state, disabled: false };
      return {
        ...closeLeft(state),
        filmOpen: false,
        popover: state.popover === "tasks" ? null : state.popover,
        disabled: true,
      };
  }
}
