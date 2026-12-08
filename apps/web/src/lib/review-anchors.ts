import type { ReviewAnchor } from "@repo/shared";
import type { Editor, TLPageId, TLShapeId } from "tldraw";

export function createReviewAnchor(editor: Editor, point: { x: number; y: number }): ReviewAnchor {
  const shape = editor.getShapeAtPoint(point, { hitInside: true });
  const local = shape ? editor.getPointInShapeSpace(shape, point) : undefined;
  return {
    pageId: editor.getCurrentPageId(),
    x: point.x,
    y: point.y,
    shapeId: shape?.id,
    localX: local?.x,
    localY: local?.y,
  };
}
export function resolveReviewAnchor(editor: Editor, anchor: ReviewAnchor) {
  const shape = anchor.shapeId ? editor.getShape(anchor.shapeId as TLShapeId) : undefined;
  if (shape && anchor.localX !== undefined && anchor.localY !== undefined) {
    const point = editor
      .getShapePageTransform(shape)
      .applyToPoint({ x: anchor.localX, y: anchor.localY });
    return { ...point, pageId: editor.getAncestorPageId(shape), deleted: false };
  }
  return { x: anchor.x, y: anchor.y, pageId: anchor.pageId, deleted: Boolean(anchor.shapeId) };
}
export function focusReviewAnchor(editor: Editor, anchor: ReviewAnchor) {
  const point = resolveReviewAnchor(editor, anchor);
  if (!editor.getPages().some((page) => page.id === point.pageId)) return;
  editor.setCurrentPage(point.pageId as TLPageId);
  editor.centerOnPoint(point);
}

/**
 * Anchor a box or lasso mark. The comment pins to the region's center and attaches to the
 * top-most shape under that center, or else to the shape the region overlaps most, so it
 * follows that object when it moves.
 */
export function createReviewAnchorForRegion(
  editor: Editor,
  points: ReadonlyArray<{ x: number; y: number }>,
): ReviewAnchor {
  if (points.length === 0) return createReviewAnchor(editor, editor.getViewportPageBounds().center);
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const region = {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
  const center = { x: (region.minX + region.maxX) / 2, y: (region.minY + region.maxY) / 2 };
  if (editor.getShapeAtPoint(center, { hitInside: true }))
    return createReviewAnchor(editor, center);
  let best: { id: TLShapeId; overlap: number } | null = null;
  for (const shape of editor.getCurrentPageShapesSorted()) {
    const bounds = editor.getShapePageBounds(shape);
    if (!bounds) continue;
    const overlap =
      Math.max(0, Math.min(bounds.maxX, region.maxX) - Math.max(bounds.minX, region.minX)) *
      Math.max(0, Math.min(bounds.maxY, region.maxY) - Math.max(bounds.minY, region.minY));
    if (overlap > 0 && (!best || overlap >= best.overlap)) best = { id: shape.id, overlap };
  }
  const shape = best ? editor.getShape(best.id) : undefined;
  if (!shape) return createReviewAnchor(editor, center);
  const local = editor.getPointInShapeSpace(shape, center);
  return {
    pageId: editor.getCurrentPageId(),
    x: center.x,
    y: center.y,
    shapeId: shape.id,
    localX: local.x,
    localY: local.y,
  };
}
