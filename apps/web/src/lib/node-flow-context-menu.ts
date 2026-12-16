/** Snapshot of the rendered context-menu rows used to compute keyboard navigation. */
export interface NodeFlowContextMenuNavigation {
  count: number;
  /** Currently highlighted item index; null means no row is highlighted yet. */
  current: number | null;
  /** Per-row availability in render order; disabled rows are skipped. */
  available: readonly boolean[];
}

/**
 * Arrow navigation wraps and skips disabled rows. With no highlight, Down starts at the top
 * and Up starts at the bottom. Returns null when no row is eligible or the input is invalid,
 * so callers can leave the highlight untouched.
 */
export function nextNodeFlowContextMenuIndex(
  state: NodeFlowContextMenuNavigation,
  direction: -1 | 1,
): number | null {
  const { count, current, available } = state;
  if (!Number.isInteger(count) || count <= 0) return null;
  if (available.length !== count) return null;
  if (current !== null && (!Number.isInteger(current) || current < 0 || current >= count)) {
    return null;
  }
  let index = current ?? (direction === 1 ? -1 : count);
  for (let step = 0; step < count; step += 1) {
    index = (index + direction + count) % count;
    if (available[index]) return index;
  }
  return null;
}
