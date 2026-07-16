const FLOATING_BAR_MAX_WIDTH = 620;
const FLOATING_BAR_VIEWPORT_PADDING = 24;

export function getViewportBoundedFloatingBarCenterX(
  preferredCenterX: number,
  viewportWidth?: number,
): number {
  if (!viewportWidth || viewportWidth < 0 || !Number.isFinite(viewportWidth)) {
    return preferredCenterX;
  }

  const availableWidth = Math.max(0, viewportWidth - FLOATING_BAR_VIEWPORT_PADDING * 2);
  const renderedWidth = Math.min(FLOATING_BAR_MAX_WIDTH, availableWidth);
  const halfWidth = renderedWidth / 2;
  const minCenter = FLOATING_BAR_VIEWPORT_PADDING + halfWidth;
  const maxCenter = viewportWidth - FLOATING_BAR_VIEWPORT_PADDING - halfWidth;

  if (maxCenter < minCenter) return viewportWidth / 2;
  return Math.min(maxCenter, Math.max(minCenter, preferredCenterX));
}
