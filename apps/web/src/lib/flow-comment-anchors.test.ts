import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import {
  createFlowAnchor,
  detachFlowAnchor,
  nextFlowNodePoint,
  resolveFlowAnchor,
  topFlowNodeAt,
} from "./flow-comment-anchors";

const node = { id: "shot", x: 100, y: 200, width: 300, height: 150 };

test("a pin follows its node and stays on it after the node changes size", () => {
  const anchor = createFlowAnchor({ x: 390, y: 210 }, node);
  assert.deepEqual(resolveFlowAnchor(anchor, node), { x: 390, y: 210 });
  assert.deepEqual(resolveFlowAnchor(anchor, { ...node, x: 600, y: 0 }), { x: 890, y: 10 });
  assert.deepEqual(resolveFlowAnchor(anchor, { ...node, width: 120 }), { x: 220, y: 210 });
});

test("without a node the pin stays where it was placed", () => {
  const free = createFlowAnchor({ x: -40, y: 12 });
  assert.deepEqual(free, { pageId: "flow", x: -40, y: 12 });
  const anchor = createFlowAnchor({ x: 390, y: 210 }, node);
  assert.deepEqual(resolveFlowAnchor(anchor), { x: 390, y: 210 });
  assert.deepEqual(detachFlowAnchor(anchor), { pageId: "flow", x: 390, y: 210 });
});

test("a click picks the node on top", () => {
  const above = { ...node, id: "above", x: 300 };
  const selected = { ...node, z: 1000 };
  assert.equal(topFlowNodeAt({ x: 350, y: 250 }, [node, above])?.id, "above");
  assert.equal(topFlowNodeAt({ x: 350, y: 250 }, [selected, above])?.id, "shot");
  assert.equal(topFlowNodeAt({ x: 350, y: 351 }, [node, above]), undefined);
});

test("comments started from the node never land outside it", () => {
  fc.assert(
    fc.property(
      fc.double({ min: 10, max: 900, noNaN: true }),
      fc.double({ min: 10, max: 900, noNaN: true }),
      fc.nat(60),
      fc.double({ min: 0.05, max: 2, noNaN: true }),
      (width, height, taken, zoom) => {
        const rect = { ...node, width, height };
        assert.equal(topFlowNodeAt(nextFlowNodePoint(rect, taken, zoom), [rect]), rect);
      },
    ),
    { seed: 77, numRuns: 300 },
  );
  assert.notDeepEqual(nextFlowNodePoint(node, 0, 1), nextFlowNodePoint(node, 1, 1));
});
