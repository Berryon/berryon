import type { Editor, VecLike } from "tldraw";
import { MOCKUP_SHAPE_TYPE, type TLMockupShape } from "./mockup-types";

type DropTargetEditor = Pick<
  Editor,
  "getCurrentPageShapes" | "getShapePageBounds" | "isShapeOrAncestorLocked"
>;

export function findMockupDropTarget(editor: DropTargetEditor, point: VecLike) {
  const mockups = editor
    .getCurrentPageShapes()
    .filter((shape): shape is TLMockupShape => shape.type === MOCKUP_SHAPE_TYPE);
  for (let i = mockups.length - 1; i >= 0; i -= 1) {
    const mockup = mockups[i];
    if (editor.isShapeOrAncestorLocked(mockup)) continue;
    const bounds = editor.getShapePageBounds(mockup.id);
    if (bounds?.containsPoint(point)) return { mockup, bounds };
  }
  return null;
}
