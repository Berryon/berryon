import assert from "node:assert/strict";
import test from "node:test";
import type { Editor, TLPageId, TLShapeId } from "tldraw";
import { createImageEditGuard, getImageEditTargetStatus } from "./image-edit-target";

test("image edits stay bound to their original page, including images in groups", () => {
  const image = { id: "shape:photo" as TLShapeId, type: "image", parentId: "shape:group" };
  let current = "page:one";
  let ancestor = "page:one";
  const editor = {
    getShapePageTransform: () => ({ rotation: () => 0 }),
    getCurrentPageId: () => current,
    getShape: (id: string) => (id === image.id ? image : undefined),
    getAncestorPageId: () => ancestor,
  } as unknown as Editor;
  const isActive = createImageEditGuard(editor, image.id, "project", () => "project");
  assert.equal(isActive(), true);
  ancestor = "page:two";
  assert.equal(isActive(), false);
  current = "page:two";
  assert.equal(isActive(), false);
});

test("axis-aligned edits reject page rotation including a rotated group but allow a full turn", () => {
  const target = { pageId: "page:one" as TLPageId, shapeId: "shape:photo" as TLShapeId };
  let rotation = 0;
  const editor = {
    getCurrentPageId: () => target.pageId,
    getShape: () => ({ type: "image", parentId: "shape:group", rotation: 0 }),
    getAncestorPageId: () => target.pageId,
    getShapePageTransform: () => ({ rotation: () => rotation }),
  } as unknown as Editor;
  const isActive = createImageEditGuard(editor, target.shapeId, "project", () => "project");
  for (rotation of [Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 8]) {
    assert.equal(getImageEditTargetStatus(editor, target), "rotated");
    assert.equal(isActive(), false);
  }
  rotation = 2 * Math.PI - 1e-9;
  assert.equal(isActive(), true);
});
