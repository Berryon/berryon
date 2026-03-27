import { StateNode, type TLStateNodeConstructor, createShapeId } from "tldraw";
import { STICKY_NOTE_SHAPE_TYPE } from "./sticky-note-types";

class Pointing extends StateNode {
  static override id = "pointing";

  override onPointerUp() {
    const { currentPagePoint } = this.editor.inputs;
    const shapeId = createShapeId();

    this.editor.createShape({
      id: shapeId,
      type: STICKY_NOTE_SHAPE_TYPE,
      x: currentPagePoint.x - 100,
      y: currentPagePoint.y - 100,
    });

    this.editor.setSelectedShapes([shapeId]);
    this.editor.setCurrentTool("select");
    this.editor.setEditingShape(shapeId);
  }

  override onCancel() {
    this.editor.setCurrentTool("select");
  }
}

export class StickyNoteTool extends StateNode {
  static override id = "sticky-note";
  static override initial = "pointing";
  static override children(): TLStateNodeConstructor[] {
    return [Pointing];
  }

  override onCancel() {
    this.editor.setCurrentTool("select");
  }
}
