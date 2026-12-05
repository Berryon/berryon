/**
 * Pure retry/failure bookkeeping shared by media previews and node primary images.
 *
 * Load failures are display-only: retrying remounts the same URL and never
 * changes canonical media, documents, or generation state.
 */

/** Retry bookkeeping for one media URL that failed to load. */
export interface MediaLoadRetryState {
  /** Remount identity for the same URL; increments on every retry. */
  attempt: number;
  /** Visible load failure. Cleared only by a successful load. */
  failed: boolean;
}

export const INITIAL_MEDIA_LOAD_RETRY: MediaLoadRetryState = {
  attempt: 0,
  failed: false,
};

/** Show the load failure; keeps the current remount attempt key. */
export function mediaLoadFailed(state: MediaLoadRetryState): MediaLoadRetryState {
  return state.failed ? state : { ...state, failed: true };
}

/** A successful load is the only thing that clears the visible failure. */
export function mediaLoadSucceeded(state: MediaLoadRetryState): MediaLoadRetryState {
  return state.failed ? { ...state, failed: false } : state;
}

/** Retry remounts the same URL and keeps the error visible until that load succeeds. */
export function mediaLoadRetried(state: MediaLoadRetryState): MediaLoadRetryState {
  return { attempt: state.attempt + 1, failed: state.failed };
}

/** React key for remounting the same URL; never changes the URL itself. */
export function mediaLoadRemountKey(url: string, attempt: number): string {
  return `${url}::attempt-${attempt}`;
}

export interface PrimaryImageFrameStatus {
  requestId: number;
  phase: "current" | "pending" | "previous";
}

/**
 * Show the node media error only when the failed frame has no visible fallback:
 * a failed current frame never loaded, and a failed pending frame is reported only
 * while the retained current frame was never successfully loaded either.
 */
export function shouldShowPrimaryImageError(
  frames: readonly PrimaryImageFrameStatus[],
  failedRequestId: number,
  loadedRequestIds: ReadonlySet<number>,
): boolean {
  if (loadedRequestIds.has(failedRequestId)) return false;
  const failed = frames.find((frame) => frame.requestId === failedRequestId);
  if (!failed) return false;
  if (failed.phase === "current") return true;
  if (failed.phase !== "pending") return false;
  const visible = frames.find((frame) => frame.phase === "current");
  return !visible || !loadedRequestIds.has(visible.requestId);
}
