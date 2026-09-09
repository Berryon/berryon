import assert from "node:assert/strict";
import test from "node:test";
import { Box, Editor, FrameShapeUtil, Group2d, Rectangle2d, type TLFrameShape } from "tldraw";
import { BerryonFrameShapeUtil } from "./frame-shape-util";

test("sketch interiors are selectable through native frame picking; ordinary frames stay hollow", (t) => {
  const heading = new Rectangle2d({
    x: 0,
    y: -30,
    width: 100,
    height: 20,
    isFilled: true,
    isLabel: true,
  });
  const nativeGeometry = new Group2d({
    children: [new Rectangle2d({ width: 640, height: 640, isFilled: false }), heading],
  });
  t.mock.method(FrameShapeUtil.prototype, "getGeometry", () => nativeGeometry);
  const shape = {
    id: "shape:board",
    type: "frame",
    props: { w: 640, h: 640 },
    meta: { sketchBoard: true },
  } as unknown as TLFrameShape;
  const util = new BerryonFrameShapeUtil({} as Editor);
  const editor = {
    getZoomLevel: () => 1,
    getViewportPageBounds: () => new Box(0, 0, 1000, 1000),
    getCurrentPageShapesSorted: () => [shape],
    isShapeHidden: () => false,
    isShapeOfType: (value: TLFrameShape, type: string) => value.type === type,
    getShapeMask: () => undefined,
    getShapeGeometry: () => util.getGeometry(shape),
    getPointInShapeSpace: (_: TLFrameShape, point: { x: number; y: number }) => point,
  } as unknown as Editor;
  const pick = (x: number, y: number) => Editor.prototype.getShapeAtPoint.call(editor, { x, y });
  assert.equal(pick(320, 320), shape);
  assert.equal(pick(20, 20), shape);
  assert.equal(pick(620, 620), shape);
  assert.equal(pick(40, -20), shape);
  assert.equal(pick(660, 320), undefined);
  assert.equal(util.getGeometry(shape).hitTestPoint({ x: 320, y: 320 }, 8, false), false);
  shape.meta = {};
  assert.equal(util.getGeometry(shape), nativeGeometry);
  assert.equal(pick(320, 320), undefined);
  assert.equal(pick(0, 320), shape);
  assert.equal(pick(40, -20), shape);
});
