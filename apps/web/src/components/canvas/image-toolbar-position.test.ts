import assert from "node:assert/strict";
import test from "node:test";
import { getImageToolbarPosition, MEDIA_LABEL_HEIGHT } from "./image-toolbar-position";

const viewport = { x: 0, y: 0, w: 1400, h: 900 };
const toolbar = { width: 600, height: 40 };
const shape = { left: 400, top: 400, right: 1000, bottom: 800 };

test("places the toolbar above the shape with a 12px gap", () => {
  assert.deepEqual(getImageToolbarPosition(shape, viewport, toolbar, 60), { x: 700, y: 348 });
});

test("lifts the toolbar clear of the media label", () => {
  const position = getImageToolbarPosition(shape, viewport, toolbar, 60, MEDIA_LABEL_HEIGHT);
  assert.equal(position?.y, 400 - MEDIA_LABEL_HEIGHT - 12 - 40);
});

test("falls below the shape when the label leaves no room above", () => {
  const high = { left: 400, top: 120, right: 1000, bottom: 500 };
  assert.equal(getImageToolbarPosition(high, viewport, toolbar, 60, MEDIA_LABEL_HEIGHT)?.y, 512);
});
