import type { Editor, TLShapeId } from "tldraw";

const DUPLICATE_OFFSET = { x: 24, y: 24 } as const;

export function duplicateShapesWithOffset(editor: Editor, shapeIds: TLShapeId[]) {
  if (shapeIds.length === 0) return;
  editor.duplicateShapes(shapeIds, DUPLICATE_OFFSET);
}
