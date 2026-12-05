/**
 * Frozen contract for local video playback controls on /flows nodes (matrix VI02 / VI16 subset).
 * Playback is read-only: it never mutates the document, creates generation tasks or uploads media.
 */
export interface NodeFlowVideoControlState {
  playing: boolean;
  currentTime: number;
  duration: number;
  muted: boolean;
  /** Playback volume in 0..1; the initial state is full volume but muted (autoplay policy). */
  volume: number;
}

export type NodeFlowVideoControlAction =
  | { type: "play" }
  | { type: "pause" }
  | { type: "toggle" }
  | { type: "time"; currentTime: number; duration?: number }
  | { type: "seekBy"; delta: number }
  | { type: "seekTo"; time: number }
  | { type: "setMuted"; muted: boolean }
  | { type: "setVolume"; volume: number };

export const NODE_FLOW_VIDEO_SEEK_STEP_SECONDS = 5;
export const NODE_FLOW_VIDEO_SEEK_STEP_LARGE_SECONDS = 10;
export const NODE_FLOW_VIDEO_VOLUME_STEP = 0.1;

export interface NodeFlowVideoControlsProps {
  src: string;
  label: string;
  className?: string;
  onOpenFullscreen?: () => void;
}
