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

export function getFloatingBarPlacement(
  preferredCenterX: number,
  viewportWidth: number | undefined,
  covered: { left: number; right: number },
) {
  const visible = (viewportWidth ?? 0) - covered.left - covered.right;
  const room = visible - FLOATING_BAR_VIEWPORT_PADDING * 2;
  if ((!covered.left && !covered.right) || room <= 0) {
    return {
      left: getViewportBoundedFloatingBarCenterX(preferredCenterX, viewportWidth),
      minWidth: "min(480px, calc(100vw - 48px))",
      width: "min(620px, calc(100vw - 48px))",
    };
  }
  return {
    left:
      covered.left + getViewportBoundedFloatingBarCenterX(preferredCenterX - covered.left, visible),
    minWidth: `min(480px, ${room}px)`,
    width: `min(620px, ${room}px)`,
  };
}
