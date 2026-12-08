import assert from "node:assert/strict";
import { test } from "node:test";
import type { Editor } from "tldraw";
import {
  applyAlignToSelectedShapes,
  computeAlignedPositions,
  computeAutoLayoutGrid,
  computeDistributedPositions,
} from "./canvas-auto-layout";

const boxes = [
  { id: "a", x: 40, y: 0, w: 20, h: 40 },
  { id: "b", x: 0, y: 5, w: 30, h: 10 },
  { id: "c", x: 100, y: 70, w: 80, h: 20 },
];
test("grid orders overlapping rows left to right and respects the largest track member", () => {
  assert.deepEqual(computeAutoLayoutGrid(boxes, { gap: 5 }), [
    { id: "b", x: 0, y: 0 },
    { id: "a", x: 85, y: 0 },
    { id: "c", x: 0, y: 45 },
  ]);
  assert.deepEqual(computeAutoLayoutGrid([]), []);
});
test("aligns all six edges or centers to the full selection bounds", () => {
  for (const [direction, axis, value] of [
    ["left", "x", 0],
    ["right", "x", 160],
    ["center-horizontal", "x", 80],
    ["top", "y", 0],
    ["bottom", "y", 50],
    ["center-vertical", "y", 25],
  ] as const) {
    assert.equal(computeAlignedPositions(boxes, direction)[0][axis], value);
  }
});
test("distribution preserves endpoints and equalizes the gaps between box edges", () => {
  assert.deepEqual(
    computeDistributedPositions(boxes, "horizontal").map((p) => p.x),
    [0, 55, 100],
  );
  assert.deepEqual(
    computeDistributedPositions(boxes, "vertical").map((p) => p.y),
    [0, 50, 70],
  );
  assert.deepEqual(computeDistributedPositions(boxes.slice(0, 1), "vertical"), [
    { id: "a", x: 40, y: 0 },
  ]);
});
test("applies page deltas in parent coordinates with one undo mark and save", (t) => {
  const actions: unknown[] = [];
  t.mock.method(EventTarget.prototype, "dispatchEvent", (event: Event) => {
    actions.push(event.type);
    return true;
  });
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: new EventTarget() });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const shapes = boxes.slice(0, 2).map((b) => ({ ...b, x: 10, y: 20, type: "geo" }));
  const editor = {
    getSelectedShapes: () => shapes,
    getShapeAncestors: () => [],
    getIsReadonly: () => false,
    isShapeOrAncestorLocked: () => false,
    getShapePageBounds: (id: string) => boxes.find((b) => b.id === id),
    getPointInParentSpace: (_: unknown, p: { x: number; y: number }) => ({ x: p.y, y: -p.x }),
    markHistoryStoppingPoint: () => actions.push("mark"),
    updateShapes: (updates: unknown) => actions.push(updates),
  } as unknown as Editor;
  assert.ok(applyAlignToSelectedShapes(editor, "left"));
  assert.deepEqual(actions, [
    "mark",
    [{ id: "a", type: "geo", x: 10, y: 60 }],
    "canvas:requestSave",
  ]);
});
