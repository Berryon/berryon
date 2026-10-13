interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ShapeScreenBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const EDGE_GAP = 8;
const SHAPE_GAP = 12;
export function getImageToolbarPosition(
  shape: ShapeScreenBounds,
  viewport: Rect,
  toolbar: { width: number; height: number },
  topBarBottom: number,
) {
  if (viewport.w <= 0 || viewport.h <= 0) return null;
  const minCenterX = viewport.x + EDGE_GAP + toolbar.width / 2;
  const maxCenterX = viewport.x + viewport.w - EDGE_GAP - toolbar.width / 2;
  const preferredCenterX = (shape.left + shape.right) / 2;
  const x =
    minCenterX > maxCenterX
      ? viewport.x + viewport.w / 2
      : Math.max(minCenterX, Math.min(preferredCenterX, maxCenterX));

  const minTop = Math.max(viewport.y, topBarBottom) + EDGE_GAP;
  const maxTop = viewport.y + viewport.h - EDGE_GAP - toolbar.height;
  if (minTop > maxTop) return null;
  const above = shape.top - SHAPE_GAP - toolbar.height;
  const below = shape.bottom + SHAPE_GAP;
  let y = minTop;
  if (above >= minTop) {
    y = Math.min(above, maxTop);
  } else if (below <= maxTop) {
    y = Math.max(below, minTop);
  }

  return { x, y };
}
