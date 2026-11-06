/**
 * Pure helpers for the canvas video player. Kept separate from React so the
 * control model (time formatting, seeking, progress, shortcuts) is testable
 * without a DOM.
 */

export const VIDEO_SEEK_STEP_SECONDS = 5;
export const VIDEO_SEEK_STEP_LARGE_SECONDS = 10;

export type VideoKeyboardCommand = "toggle" | "seek-backward" | "seek-forward" | "toggle-mute";

export function formatVideoTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const wholeSeconds = String(total % 60).padStart(2, "0");
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${wholeSeconds}`;
  return `${minutes}:${wholeSeconds}`;
}

export function normalizeVideoDuration(duration: number): number {
  return Number.isFinite(duration) && duration > 0 ? duration : 0;
}

export function clampVideoTime(currentTime: number, duration: number): number {
  const safeDuration = normalizeVideoDuration(duration);
  if (!Number.isFinite(currentTime) || currentTime < 0) return 0;
  if (safeDuration === 0) return 0;
  return Math.min(currentTime, safeDuration);
}

export function getVideoProgressPercent(currentTime: number, duration: number): number {
  const safeDuration = normalizeVideoDuration(duration);
  if (safeDuration === 0) return 0;
  return (clampVideoTime(currentTime, safeDuration) / safeDuration) * 100;
}

export function getVideoSeekDelta(shift: boolean): number {
  return shift ? VIDEO_SEEK_STEP_LARGE_SECONDS : VIDEO_SEEK_STEP_SECONDS;
}

/** Space toggles playback, arrows seek, M toggles mute; everything else is ignored. */
export function getVideoKeyboardCommand(key: string): VideoKeyboardCommand | null {
  switch (key) {
    case " ":
    case "Space":
    case "Spacebar":
      return "toggle";
    case "ArrowLeft":
      return "seek-backward";
    case "ArrowRight":
      return "seek-forward";
    case "m":
    case "M":
      return "toggle-mute";
    default:
      return null;
  }
}

export function getVideoKeyboardSeekDelta(
  command: Extract<VideoKeyboardCommand, "seek-backward" | "seek-forward">,
  shift: boolean,
): number {
  const delta = getVideoSeekDelta(shift);
  return command === "seek-backward" ? -delta : delta;
}
