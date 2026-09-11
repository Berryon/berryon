import assert from "node:assert/strict";
import test from "node:test";
import { movePreviewLayer } from "./layerize-preview";

test("preview movement keeps normalized geometry and leaves dragged layers reachable", () => {
  const bounds = { x: 0.25, y: 0.2, w: 0.4, h: 0.3 };
  assert.deepEqual(movePreviewLayer(bounds, 0.125, 0.25), { x: 0.375, y: 0.45 });
  assert.deepEqual(movePreviewLayer(bounds, 100, 100), { x: 0.95, y: 0.95 });
  const moved = movePreviewLayer(bounds, -100, -100);
  assert.ok(Math.abs(moved.x + bounds.w - 0.05) < 1e-9);
  assert.ok(Math.abs(moved.y + bounds.h - 0.05) < 1e-9);
  assert.deepEqual(bounds, { x: 0.25, y: 0.2, w: 0.4, h: 0.3 });
});
