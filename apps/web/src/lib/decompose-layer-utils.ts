import type { DecomposedLayer } from "@repo/shared";

/**
 * Order returned by the API is already [background, subject-1, ...], but
 * callers may receive them out of order due to parallel R2 uploads.
 * Sort defensively: background first, then subjects by ascending index
 * so the last-created shape (highest index) ends up on top in tldraw z-order.
 */
export function sortLayersForCreation<T extends DecomposedLayer & { zOrder?: number }>(
  layers: T[],
): T[] {
  return [...layers].sort((a, b) => {
    if (a.zOrder !== undefined && b.zOrder !== undefined)
      return a.zOrder - b.zOrder || a.index - b.index;
    if (a.type === "background" && b.type !== "background") return -1;
    if (b.type === "background" && a.type !== "background") return 1;
    return a.index - b.index;
  });
}

/**
 * Returns the subject layer that should be selected after decomposition.
 * The top subject is the one with the highest index (created last, sits on top).
 */
export function pickTopSubjectLayer(layers: DecomposedLayer[]): DecomposedLayer | null {
  const subjects = layers.filter((l) => l.type === "subject");
  if (subjects.length === 0) return null;
  return subjects.reduce((top, cur) => (cur.index > top.index ? cur : top));
}
