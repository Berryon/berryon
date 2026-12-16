import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import { getNodeFlowViewportShift } from "./viewport-clamp";

const MARGIN = 12;

test("a panel that fits the viewport always ends up fully inside it", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1024, max: 3000 }), // viewport width
      fc.integer({ min: 200, max: 1000 }), // panel width
      fc.integer({ min: -4000, max: 4000 }), // panel left before clamping
      (viewport, width, left) => {
        fc.pre(width <= viewport - 2 * MARGIN);
        const shift = getNodeFlowViewportShift(
          { left, right: left + width },
          { left: 0, right: viewport },
          MARGIN,
        );
        assert.ok(left + shift >= MARGIN);
        assert.ok(left + width + shift <= viewport - MARGIN);
        // Already-visible panels do not move.
        if (left >= MARGIN && left + width <= viewport - MARGIN) assert.equal(shift, 0);
      },
    ),
  );
});

test("G6: a 680px composer under a node at the right edge of a 1100px window is pulled in", () => {
  // QA: composer at x=445..1125 in a 1100px window clipped the run button.
  const shift = getNodeFlowViewportShift({ left: 445, right: 1125 }, { left: 0, right: 1100 });
  assert.equal(445 + 680 + shift, 1100 - MARGIN);
});

test("a panel wider than the viewport keeps its start visible", () => {
  assert.equal(getNodeFlowViewportShift({ left: -50, right: 950 }, { left: 0, right: 800 }), 62);
});
