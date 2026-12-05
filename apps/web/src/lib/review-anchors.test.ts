import assert from "node:assert/strict";
import test from "node:test";
import type { Editor } from "tldraw";
import { createReviewAnchor, focusReviewAnchor, resolveReviewAnchor } from "./review-anchors";

test("object anchors move with the object transform and retain the original canvas fallback", () => {
  let exists = true;
  let offset = 100;
  const editor = {
    getShapeAtPoint: () => ({ id: "shape:1" }),
    getPointInShapeSpace: (_shape: unknown, point: { x: number; y: number }) => ({
      x: point.x - 100,
      y: point.y - 200,
    }),
    getCurrentPageId: () => "page:1",
    getShape: () => (exists ? { id: "shape:1" } : undefined),
    getShapePageTransform: () => ({
      applyToPoint: (point: { x: number; y: number }) => ({
        x: point.x + offset,
        y: point.y + 200,
      }),
    }),
    getAncestorPageId: () => "page:2",
    getPages: () => [{ id: "page:2" }],
    setCurrentPage: (page: string) => assert.equal(page, "page:2"),
    centerOnPoint: (point: { x: number; y: number }) => assert.equal(point.x, 310),
  } as unknown as Editor;
  const anchor = createReviewAnchor(editor, { x: 110, y: 220 });
  assert.equal(anchor.localX, 10);
  assert.equal(anchor.localY, 20);
  offset = 300;
  assert.deepEqual(resolveReviewAnchor(editor, anchor), {
    x: 310,
    y: 220,
    pageId: "page:2",
    deleted: false,
  });
  focusReviewAnchor(editor, anchor);
  exists = false;
  assert.deepEqual(resolveReviewAnchor(editor, anchor), {
    x: 110,
    y: 220,
    pageId: "page:1",
    deleted: true,
  });
  // The removed page must not be passed into tldraw.
  focusReviewAnchor(editor, anchor);
});
