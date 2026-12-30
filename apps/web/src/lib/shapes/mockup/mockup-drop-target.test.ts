import assert from "node:assert/strict";
import test from "node:test";
import { Box, type TLShape } from "tldraw";
import { findMockupDropTarget } from "./mockup-drop-target";
import { MOCKUP_SHAPE_TYPE } from "./mockup-types";

const shape = (id: string, type: string = MOCKUP_SHAPE_TYPE) =>
  ({ id: `shape:${id}`, type }) as unknown as TLShape;

function editorWith(shapes: TLShape[], locked: string[] = []) {
  return {
    getCurrentPageShapes: () => shapes,
    getShapePageBounds: () => new Box(0, 0, 100, 100),
    isShapeOrAncestorLocked: (target?: TLShape | string) =>
      locked.includes(String(typeof target === "string" ? target : target?.id)),
  } as unknown as Parameters<typeof findMockupDropTarget>[0];
}

test("drops on the top-most mockup under the pointer", () => {
  const editor = editorWith([shape("below"), shape("above"), shape("photo", "image")]);
  assert.equal(findMockupDropTarget(editor, { x: 50, y: 50 })?.mockup.id, "shape:above");
  assert.equal(findMockupDropTarget(editor, { x: 150, y: 50 }), null);
});

test("a locked mockup is not a drop target, so the dragged image stays on the canvas", () => {
  const shapes = [shape("below"), shape("above")];
  const point = { x: 50, y: 50 };
  assert.equal(findMockupDropTarget(editorWith([shape("only")], ["shape:only"]), point), null);
  assert.equal(
    findMockupDropTarget(editorWith(shapes, ["shape:above"]), point)?.mockup.id,
    "shape:below",
  );
});
