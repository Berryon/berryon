import assert from "node:assert/strict";
import test from "node:test";
import { isReviewPointInViewport, projectReviewCursor } from "./review-cursor";

test("review cursors use the current camera and only appear on the current visible page", () => {
  const viewport = { x: 100, y: 50, w: 500, h: 300 };
  const camera = {
    x: 0,
    y: 0,
    z: 1,
    pageId: "page:1",
    screenWidth: 500,
    screenHeight: 300,
    cursor: { x: 20, y: 30 },
  };
  const screen = (point: { x: number; y: number }) => ({ x: point.x + 100, y: point.y + 50 });
  assert.deepEqual(projectReviewCursor(camera, "page:1", viewport, screen), { x: 20, y: 30 });
  assert.equal(projectReviewCursor(camera, "page:2", viewport, screen), null);
  assert.equal(projectReviewCursor(null, "page:1", viewport, screen), null);
  assert.equal(
    projectReviewCursor({ ...camera, cursor: undefined }, "page:1", viewport, screen),
    null,
  );
  assert.equal(
    projectReviewCursor(camera, "page:1", viewport, () => ({ x: 99, y: 100 })),
    null,
  );
  assert.equal(
    projectReviewCursor(camera, "page:1", viewport, () => ({ x: 600, y: 100 })),
    null,
  );
  assert.equal(isReviewPointInViewport({ x: 100, y: 50 }, viewport), true);
  assert.equal(isReviewPointInViewport({ x: 100, y: 350 }, viewport), false);
  // A stationary pointer must be converted again when the receiving camera moves.
  assert.deepEqual(
    projectReviewCursor(camera, "page:1", viewport, (point) => ({
      x: point.x + 120,
      y: point.y + 60,
    })),
    { x: 40, y: 40 },
  );
});
