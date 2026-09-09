import assert from "node:assert/strict";
import test from "node:test";
import type { Editor, TLFrameShape } from "tldraw";
import { getSketchDimensions, isSketchBoard, renderSketchBoard } from "./sketch-board";

test("sketch export clips only board descendants and produces an immutable upload file", async () => {
  const board = {
    id: "shape:board",
    type: "frame",
    props: { w: 640, h: 640 },
    meta: { sketchBoard: true },
  } as unknown as TLFrameShape;
  assert.equal(isSketchBoard(board), true);
  const bounds = { x: 20, y: 40, w: 640, h: 640 };
  const editor = {
    getShapeAndDescendantIds: () => new Set([board.id, "shape:stroke"]),
    getShapePageBounds: () => bounds,
    toImage: async (ids: string[], options: Record<string, unknown>) => {
      assert.deepEqual(ids, ["shape:stroke"]);
      assert.equal(options.bounds, bounds);
      assert.equal(options.padding, 0);
      assert.equal(options.background, true);
      return { blob: new Blob(["snapshot"], { type: "image/png" }) };
    },
  } as unknown as Editor;
  const file = await renderSketchBoard(editor, board);
  assert.equal(file.type, "image/png");
  assert.equal(await file.text(), "snapshot");
  assert.deepEqual(getSketchDimensions(640, 640), {
    aspectRatio: "1:1",
    width: 1024,
    height: 1024,
  });
  assert.deepEqual(getSketchDimensions(640, 800), {
    aspectRatio: "4:5",
    width: 1024,
    height: 1280,
  });
  editor.getShapeAndDescendantIds = () => new Set([board.id]);
  await assert.rejects(renderSketchBoard(editor, board));
});
