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
