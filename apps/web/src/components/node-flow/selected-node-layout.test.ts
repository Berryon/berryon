import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import {
  COMPOSER_NARROW_WIDTH,
  COMPOSER_WIDTH,
  insetArea,
  isInView,
  type LayoutRect,
  placeComposer,
  placeToolbar,
  viewportWithRoom,
} from "./selected-node-layout";

const area: LayoutRect = { x: 0, y: 64, w: 1440, h: 772 };
const composer = { w: COMPOSER_WIDTH, h: 190 };
const toolbarSize = { w: 420, h: 42 };
const touches = (a: LayoutRect, b: LayoutRect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function place(node: LayoutRect, neighbours: LayoutRect[] = [], bounds = area) {
  const toolbar = placeToolbar(node, toolbarSize, bounds);
  return {
    toolbar,
    placement: placeComposer({ node, toolbar, area: bounds, composer, neighbours }),
  };
}

test("docked panels and bars shrink the free area", () => {
  assert.deepEqual(
    insetArea({ x: 10, y: 0, w: 1440, h: 900 }, { left: 400, right: 40, top: 64, bottom: 64 }),
    { x: 410, y: 64, w: 1000, h: 772 },
  );
});

test("a node panned under a docked panel is out of view", () => {
  const free = { ...area, x: 400, w: 1040 };
  assert.equal(isInView({ x: 100, y: 200, w: 250, h: 300 }, free), false);
  assert.equal(isInView({ x: 300, y: 200, w: 250, h: 300 }, free), true);
});

test("the composer opens centred below when there is room", () => {
  const { placement } = place({ x: 600, y: 240, w: 200, h: 200 });
  assert.equal(placement?.side, "below");
  assert.equal(placement?.x, 700 - COMPOSER_WIDTH / 2);
});

test("it slides or changes side instead of covering the next nodes", () => {
  const node = { x: 700, y: 220, w: 160, h: 280 };
  const column = [0, 1, 2].map((row) => ({ x: 1020, y: 200 + row * 220, w: 160, h: 200 }));
  const { placement } = place(node, column);
  assert.ok(placement);
  const rect = { x: placement.x, y: placement.y, w: placement.width, h: composer.h };
  assert.ok(column.every((item) => !touches(rect, item)));
});

test("a tall node gets the composer beside it", () => {
  const { placement } = place({ x: 60, y: 130, w: 390, h: 690 });
  assert.equal(placement?.side, "right");
});

test("a node that fills the view leaves no place, and making room creates one", () => {
  const node = { x: 100, y: 80, w: 1200, h: 740 };
  assert.equal(place(node).placement, null);
  const viewport = viewportWithRoom(
    { x: 0, y: 0, width: 600, height: 370 },
    area,
    composer,
    toolbarSize.h,
    2,
  );
  const next = {
    x: viewport.x,
    y: viewport.y,
    w: 600 * viewport.zoom,
    h: 370 * viewport.zoom,
  };
  assert.equal(place(next).placement?.side, "below");
});

test("the chosen side survives panning until it stops fitting", () => {
  const node = { x: 600, y: 240, w: 200, h: 200 };
  const toolbar = placeToolbar(node, toolbarSize, area);
  const current = { side: "right", alignment: "start", width: COMPOSER_NARROW_WIDTH } as const;
  const input = { toolbar, area, composer, neighbours: [], current };
  assert.equal(placeComposer({ ...input, node })?.side, "right");
  const moved = { ...node, x: 1100 };
  assert.notEqual(
    placeComposer({ ...input, node: moved, toolbar: placeToolbar(moved, toolbarSize, area) })?.side,
    "right",
  );
});

test("an open minimap and the bottom toolbar are never covered", () => {
  const minimap = { x: 1236, y: 660, w: 192, h: 132 };
  const bar = { x: 560, y: 720, w: 320, h: 44 };
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 1240 }),
      fc.integer({ min: 100, max: 600 }),
      fc.integer({ min: 80, max: 400 }),
      (x, y, size) => {
        const node = { x, y, w: size, h: size };
        const toolbar = placeToolbar(node, toolbarSize, area);
        const placement = placeComposer({
          node,
          toolbar,
          area,
          composer,
          neighbours: [],
          chrome: [minimap, bar],
        });
        if (!placement) return;
        const rect = { x: placement.x, y: placement.y, w: placement.width, h: composer.h };
        assert.ok(!touches(rect, minimap) && !touches(rect, bar));
      },
    ),
  );
  const besideMinimap = { x: 560, y: 300, w: 260, h: 400 };
  assert.ok(
    placeComposer({
      node: besideMinimap,
      toolbar: null,
      area,
      composer,
      neighbours: [],
      chrome: [minimap],
    }),
  );
});

test("a placed composer is always inside the area and never on its node, title or toolbar", () => {
  fc.assert(
    fc.property(
      fc.record({
        x: fc.integer({ min: -400, max: 1600 }),
        y: fc.integer({ min: -400, max: 1000 }),
        w: fc.integer({ min: 40, max: 1200 }),
        h: fc.integer({ min: 40, max: 1200 }),
      }),
      fc.integer({ min: 340, max: 1440 }),
      (node, width) => {
        const bounds = { ...area, w: width };
        const { toolbar, placement } = place(node, [], bounds);
        if (!placement) return;
        const rect = { x: placement.x, y: placement.y, w: placement.width, h: composer.h };
        assert.ok(rect.x >= bounds.x && rect.x + rect.w <= bounds.x + bounds.w);
        assert.ok(rect.y >= bounds.y && rect.y + rect.h <= bounds.y + bounds.h);
        assert.ok(!touches(rect, { ...node, y: node.y - 24, h: node.h + 24 }));
        assert.ok(!toolbar || !touches(rect, toolbar));
      },
    ),
  );
});
