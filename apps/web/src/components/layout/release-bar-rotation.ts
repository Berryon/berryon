export const RELEASE_BAR_ROTATION_MS = 6000;

export type ReleaseBarRotation = { index: number; stopped: boolean };

/** A single announcement, or a reduced-motion visitor, never gets an auto-advancing bar. */
export function shouldAutoRotate(count: number, reducedMotion: boolean): boolean {
  return count > 1 && !reducedMotion;
}

/** One full cycle through the queue, then stop on the last item. */
export function advanceRotation(index: number, count: number): ReleaseBarRotation {
  if (count <= 1) return { index: 0, stopped: true };
  const next = Math.min(index + 1, count - 1);
  return { index: next, stopped: next >= count - 1 };
}
