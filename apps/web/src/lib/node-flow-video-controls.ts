import {
  NODE_FLOW_VIDEO_SEEK_STEP_LARGE_SECONDS,
  NODE_FLOW_VIDEO_SEEK_STEP_SECONDS,
  NODE_FLOW_VIDEO_VOLUME_STEP,
  type NodeFlowVideoControlAction,
  type NodeFlowVideoControlState,
} from "./node-flow-video-controls-types";

const HOUR_SECONDS = 3_600;

/**
 * Pure state model for local video playback controls on /flows nodes (matrix VI02/VI16 subset).
 *
 * The model never touches the document, the network or React: components dispatch actions from
 * `<video>` events, the reducer only returns a new state object, and helpers format the values.
 * Invalid geometry (NaN/Infinity durations, negative times) is normalized to safe values instead of
 * throwing so malformed media metadata cannot break the controls.
 */
export function initialNodeFlowVideoControlState(): NodeFlowVideoControlState {
  return { playing: false, currentTime: 0, duration: 0, muted: true, volume: 1 };
}

/** Immutable reducer. Clamps `currentTime` to [0, duration] for every time-related action. */
export function reduceNodeFlowVideoControl(
  state: NodeFlowVideoControlState,
  action: NodeFlowVideoControlAction,
): NodeFlowVideoControlState {
  switch (action.type) {
    case "play":
      return { ...state, playing: true };
    case "pause":
      return { ...state, playing: false };
    case "toggle":
      return { ...state, playing: !state.playing };
    case "setMuted":
      return { ...state, muted: action.muted };
    case "setVolume": {
      const volume = normalizeVolume(action.volume);
      // A zero volume is effectively muted; raising it again unmutes.
      return { ...state, volume, muted: volume === 0 };
    }
    case "time": {
      const duration =
        action.duration === undefined
          ? normalizeDuration(state.duration)
          : normalizeDuration(action.duration);
      return { ...state, duration, currentTime: clampCurrentTime(action.currentTime, duration) };
    }
    case "seekTo": {
      const duration = normalizeDuration(state.duration);
      return { ...state, duration, currentTime: clampCurrentTime(action.time, duration) };
    }
    case "seekBy": {
      const duration = normalizeDuration(state.duration);
      const base = Number.isFinite(state.currentTime) ? state.currentTime : 0;
      const delta = Number.isFinite(action.delta) ? action.delta : 0;
      return { ...state, duration, currentTime: clampCurrentTime(base + delta, duration) };
    }
    default:
      return state;
  }
}

/** Formats playback time as `m:ss` below one hour and `h:mm:ss` from one hour on. */
export function formatNodeFlowVideoTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / HOUR_SECONDS);
  const minutes = Math.floor((total % HOUR_SECONDS) / 60);
  const wholeSeconds = total % 60;
  const paddedSeconds = String(wholeSeconds).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${paddedSeconds}`;
  }
  return `${minutes}:${paddedSeconds}`;
}

/**
 * Maps a keyboard key to a control action.
 *
 * Shift-modified seek keys are passed as combo strings (`"Shift+ArrowLeft"`), because a plain
 * `KeyboardEvent.key` does not carry modifier state. `state` is needed to invert mute on `m`/`M`.
 * Space, ArrowLeft/ArrowRight, Shift+ArrowUp/Down and m/M are handled; everything else
 * returns null.
 */
export function nodeFlowVideoKeyboardAction(
  key: string,
  state: NodeFlowVideoControlState,
): NodeFlowVideoControlAction | null {
  const parts = key.split("+");
  const baseKey = parts[parts.length - 1] ?? key;
  const shift = parts.length > 1 && parts[0] === "Shift";
  switch (baseKey) {
    case " ":
    case "Space":
      return { type: "toggle" };
    case "ArrowLeft":
      return {
        type: "seekBy",
        delta: shift
          ? -NODE_FLOW_VIDEO_SEEK_STEP_LARGE_SECONDS
          : -NODE_FLOW_VIDEO_SEEK_STEP_SECONDS,
      };
    case "ArrowRight":
      return {
        type: "seekBy",
        delta: shift ? NODE_FLOW_VIDEO_SEEK_STEP_LARGE_SECONDS : NODE_FLOW_VIDEO_SEEK_STEP_SECONDS,
      };
    case "ArrowUp":
      return shift
        ? { type: "setVolume", volume: state.volume + NODE_FLOW_VIDEO_VOLUME_STEP }
        : null;
    case "ArrowDown":
      return shift
        ? { type: "setVolume", volume: state.volume - NODE_FLOW_VIDEO_VOLUME_STEP }
        : null;
    case "m":
    case "M":
      return { type: "setMuted", muted: !state.muted };
    default:
      return null;
  }
}

/** Playback progress in percent, clamped to 0..100; an invalid/zero duration reports 0. */
export function getNodeFlowVideoProgressPercent(state: NodeFlowVideoControlState): number {
  const duration = normalizeDuration(state.duration);
  if (duration <= 0) return 0;
  const currentTime = Number.isFinite(state.currentTime) ? state.currentTime : 0;
  const clamped = Math.min(Math.max(currentTime, 0), duration);
  return (clamped / duration) * 100;
}

/** Snaps to the 2-decimal UI domain so repeated 0.1 steps cannot drift to 1e-16. */
function normalizeVolume(volume: number): number {
  // +Infinity hits the upper clamp before the finite guard; NaN/-Infinity fall to 0.
  if (volume >= 1) return 1;
  if (!Number.isFinite(volume) || volume <= 0) return 0;
  return Math.round(volume * 100) / 100;
}

function normalizeDuration(duration: number): number {
  return Number.isFinite(duration) && duration > 0 ? duration : 0;
}

function clampCurrentTime(currentTime: number, duration: number): number {
  if (!Number.isFinite(currentTime)) return 0;
  return Math.min(Math.max(currentTime, 0), duration);
}
