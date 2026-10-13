import assert from "node:assert/strict";
import test from "node:test";
import { getImageToolbarPosition } from "./image-toolbar-position";

const viewport = { x: 80, y: 40, w: 720, h: 500 };
const toolbar = { width: 400, height: 40 };

test("toolbar stays inside the visible canvas and clears its top controls", () => {
  assert.deepEqual(
    getImageToolbarPosition(
      { left: 90, right: 190, top: 250, bottom: 350 },
      viewport,
      toolbar,
      104,
    ),
    { x: 288, y: 198 },
  );
  assert.deepEqual(
    getImageToolbarPosition(
      { left: 690, right: 790, top: 250, bottom: 350 },
      viewport,
      toolbar,
      104,
    ),
    { x: 592, y: 198 },
  );
  assert.equal(
    getImageToolbarPosition(
      { left: 250, right: 350, top: 105, bottom: 205 },
      viewport,
      toolbar,
      104,
    )?.y,
    217,
  );
});

test("large or offscreen selections keep the toolbar reachable", () => {
  assert.deepEqual(
    getImageToolbarPosition(
      { left: -500, right: 1500, top: -1000, bottom: 1500 },
      viewport,
      toolbar,
      104,
    ),
    { x: 500, y: 112 },
  );
  assert.deepEqual(
    getImageToolbarPosition(
      { left: 80, right: 140, top: 60, bottom: 130 },
      { x: 80, y: 40, w: 180, h: 180 },
      { width: 160, height: 40 },
      104,
    ),
    { x: 168, y: 142 },
  );
});

test("wrapped navigation moves the toolbar below its measured bottom", () => {
  const selected = { left: 113, right: 277, top: 122, bottom: 362 };
  const narrowViewport = { x: 0, y: 0, w: 390, h: 400 };
  const narrowToolbar = { width: 164, height: 42 };
  assert.deepEqual(getImageToolbarPosition(selected, narrowViewport, narrowToolbar, 44), {
    x: 195,
    y: 68,
  });
  assert.deepEqual(getImageToolbarPosition(selected, narrowViewport, narrowToolbar, 100), {
    x: 195,
    y: 108,
  });
  assert.equal(getImageToolbarPosition(selected, narrowViewport, narrowToolbar, 380), null);
  assert.equal(
    getImageToolbarPosition(selected, { x: 0, y: 0, w: 0, h: 400 }, narrowToolbar, 100),
    null,
  );
});
