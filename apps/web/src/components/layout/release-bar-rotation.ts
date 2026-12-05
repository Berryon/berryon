export const RELEASE_BAR_ROTATION_MS = 6000;

/** Matches the vertical slide-up transition so the outgoing slide can be retired after it. */
export const RELEASE_BAR_SLIDE_MS = 500;

export type ReleaseBarRotation = { index: number };

/** A single announcement, or a reduced-motion visitor, never gets an auto-advancing bar. */
export function shouldAutoRotate(count: number, reducedMotion: boolean): boolean {
  return count > 1 && !reducedMotion;
}

/** Wraps back to the newest announcement, so the queue keeps cycling instead of stopping. */
export function advanceRotation(index: number, count: number): ReleaseBarRotation {
  if (count <= 1) return { index: 0 };
  return { index: (index + 1) % count };
}
