import type { Editor, TLPageId, TLShapeId } from "tldraw";

export interface ImageEditTarget {
  pageId: TLPageId;
  shapeId: TLShapeId;
}

export function getImageEditTargetStatus(
  editor: Editor,
  { pageId, shapeId }: ImageEditTarget,
): "active" | "inactive" | "rotated" {
  if (editor.isDisposed || editor.getCurrentPageId() !== pageId) return "inactive";
  const shape = editor.getShape(shapeId);
  if (shape?.type !== "image" || editor.getAncestorPageId(shape) !== pageId) return "inactive";
  // Axis-aligned overlays cannot map a rotated selection back to the source.
  // Include parent rotations and tolerate roundoff after a full turn.
  const rotation = editor.getShapePageTransform(shapeId).rotation();
  const turns = rotation / (2 * Math.PI);
  return Math.abs(turns - Math.round(turns)) < 1e-7 ? "active" : "rotated";
}

/** Capture the submitting page before any await, including purchase dialogs. */
export function createImageEditGuard(
  editor: Editor,
  shapeId: TLShapeId,
  projectId: string,
  getActiveProjectId: () => string | null,
) {
  const target = { shapeId, pageId: editor.getCurrentPageId() };
  return () =>
    getActiveProjectId() === projectId && getImageEditTargetStatus(editor, target) === "active";
}
