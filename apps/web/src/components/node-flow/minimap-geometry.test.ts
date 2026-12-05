import assert from "node:assert/strict";
import test from "node:test";
import {
  getNodeFlowMiniMapClickViewport,
  getNodeFlowMiniMapDragViewport,
  getNodeFlowMiniMapGeometry,
  isNodeFlowMiniMapFramePoint,
} from "./minimap-geometry";

const canvas = { width: 1470, height: 998 };

test("custom viewport mapping matches source 57 and omits native SVG offsetScale", () => {
  const geometry = getNodeFlowMiniMapGeometry([], { x: 0, y: 0, zoom: 1 }, canvas);
  assert.equal(geometry.scale, 200 / 1470);
  assert.ok(Math.abs(geometry.frame.x) < 1e-10);
  assert.ok(Math.abs(geometry.frame.width - 200) < 1e-10);
  assert.ok(Math.abs(geometry.frame.y - 7.10884353741497) < 1e-10);
  assert.ok(Math.abs(geometry.frame.height - 135.78231292517006) < 1e-10);
});

test("bounds include hidden nodes, parent world offsets and measured sizes", () => {
  const geometry = getNodeFlowMiniMapGeometry(
    [
      { id: "parent", position: { x: 100, y: 200 }, width: 10, height: 10 },
      {
        id: "child",
        parentId: "parent",
        position: { x: 20, y: 30 },
        width: 1000,
        height: 1000,
        measured: { width: 200, height: 300 },
        hidden: true,
      },
    ],
    { x: 0, y: 0, zoom: 1 },
    { width: 100, height: 100 },
  );
  assert.deepEqual(geometry.bounds, { x: -0, y: -0, width: 320, height: 530 });
});

test("missing parents keep local positions and absent dimensions stay zero", () => {
  const geometry = getNodeFlowMiniMapGeometry(
    [{ id: "orphan", parentId: "missing", position: { x: -20, y: -30 } }],
    { x: 0, y: 0, zoom: 1 },
    { width: 100, height: 100 },
  );
  assert.deepEqual(geometry.bounds, { x: -20, y: -30, width: 120, height: 130 });
});

test("empty maps retain the source world-origin point outside a translated viewport", () => {
  const geometry = getNodeFlowMiniMapGeometry(
    [],
    { x: -1000, y: -500, zoom: 2 },
    { width: 200, height: 100 },
  );
  assert.deepEqual(geometry.bounds, { x: 0, y: 0, width: 600, height: 300 });
});

test("zero-sized canvas uses the source identity mapping", () => {
  const geometry = getNodeFlowMiniMapGeometry([], { x: 0, y: 0, zoom: 1 }, { width: 0, height: 0 });
  assert.equal(geometry.scale, 1);
  assert.equal(geometry.offsetX, 0);
  assert.equal(geometry.offsetY, 0);
});

test("clicking outside the viewport centers that world point without changing zoom", () => {
  const viewport = { x: -200, y: -100, zoom: 2 };
  const geometry = getNodeFlowMiniMapGeometry([], viewport, canvas);
  const point = { x: 150, y: 25 };
  const next = getNodeFlowMiniMapClickViewport(point, geometry, viewport, canvas);
  const world = {
    x: (point.x - geometry.offsetX) / geometry.scale,
    y: (point.y - geometry.offsetY) / geometry.scale,
  };
  assert.equal(next.zoom, viewport.zoom);
  assert.equal(world.x * next.zoom + next.x, canvas.width / 2);
  assert.equal(world.y * next.zoom + next.y, canvas.height / 2);
});

test("viewport hit testing includes all four edges", () => {
  const frame = { x: 10, y: 20, width: 80, height: 60 };
  assert.equal(isNodeFlowMiniMapFramePoint({ x: 10, y: 20 }, frame), true);
  assert.equal(isNodeFlowMiniMapFramePoint({ x: 90, y: 80 }, frame), true);
  assert.equal(isNodeFlowMiniMapFramePoint({ x: 9.99, y: 20 }, frame), false);
});

test("dragging uses the latest mapping scale and the initial viewport zoom", () => {
  const start = { x: -200, y: -100, zoom: 1.3 };
  const delta = { x: 20, y: -10 };
  assert.deepEqual(getNodeFlowMiniMapDragViewport(delta, 0.1, start), {
    x: -460,
    y: 30,
    zoom: 1.3,
  });
  assert.deepEqual(getNodeFlowMiniMapDragViewport(delta, 0.2, start), {
    x: -330,
    y: -35,
    zoom: 1.3,
  });
});
