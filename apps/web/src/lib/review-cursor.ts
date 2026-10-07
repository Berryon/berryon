import type { ReviewCamera } from "@repo/shared";

type Point = { x: number; y: number };
type Viewport = Point & { w: number; h: number };

export function isReviewPointInViewport(point: Point, viewport: Viewport) {
  return (
    point.x >= viewport.x &&
    point.y >= viewport.y &&
    point.x < viewport.x + viewport.w &&
    point.y < viewport.y + viewport.h
  );
}

/** Cursor pixels are local to the clipped viewport, while presence stores page coordinates. */
export function projectReviewCursor(
  camera: ReviewCamera | null,
  pageId: string,
  viewport: Viewport,
  pageToScreen: (point: Point) => Point,
) {
  if (!camera?.cursor || camera.pageId !== pageId) return null;
  const point = pageToScreen(camera.cursor);
  if (!isReviewPointInViewport(point, viewport)) return null;
  return { x: point.x - viewport.x, y: point.y - viewport.y };
}
