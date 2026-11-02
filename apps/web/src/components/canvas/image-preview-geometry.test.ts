import assert from "node:assert/strict";
import test from "node:test";
import { clampPreviewView, getPreviewFitScale, zoomPreviewAt } from "./image-preview-geometry";

const image = { width: 4000, height: 2000 };
const viewport = { width: 1000, height: 800 };

test("fit preserves source aspect ratio and never enlarges small images", () => {
  assert.equal(getPreviewFitScale(image, viewport), 0.25);
  assert.equal(getPreviewFitScale({ width: 1000, height: 4000 }, viewport), 0.2);
  assert.equal(getPreviewFitScale({ width: 100, height: 80 }, viewport), 1);
  assert.equal(getPreviewFitScale(image, { width: 0, height: 0 }), 1);
});

test("zoom keeps the image point under the cursor fixed when within pan bounds", () => {
  const view = { scale: 0.5, x: 50, y: -20 };
  const anchor = { x: 100, y: 40 };
  const result = zoomPreviewAt(view, 1, anchor, image, viewport);
  assert.deepEqual(result, { scale: 1, x: 0, y: -80 });
  assert.equal((anchor.x - result.x) / result.scale, (anchor.x - view.x) / view.scale);
  assert.equal((anchor.y - result.y) / result.scale, (anchor.y - view.y) / view.scale);
});

test("zoom clamps to fit and 800 percent, using the actual clamped scale for anchoring", () => {
  assert.deepEqual(
    zoomPreviewAt({ scale: 1, x: 200, y: 100 }, 0.001, { x: 0, y: 0 }, image, viewport),
    { scale: 0.25, x: 0, y: 0 },
  );
  assert.deepEqual(
    zoomPreviewAt({ scale: 4, x: 0, y: 0 }, 100, { x: 100, y: 50 }, image, viewport),
    { scale: 8, x: -100, y: -50 },
  );
});

test("pan stops at image edges and centers any dimension smaller than the viewport", () => {
  assert.deepEqual(clampPreviewView({ scale: 1, x: 9000, y: -9000 }, image, viewport), {
    scale: 1,
    x: 1500,
    y: -600,
  });
  assert.deepEqual(clampPreviewView({ scale: 0.25, x: 20, y: 30 }, image, viewport), {
    scale: 0.25,
    x: 0,
    y: 0,
  });
});
