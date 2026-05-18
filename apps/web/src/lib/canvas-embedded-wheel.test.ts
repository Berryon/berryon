import assert from "node:assert/strict";
import test from "node:test";
import { getEmbeddedCanvasWheelDecision } from "./canvas-embedded-wheel";

function scrollArea(overrides: Partial<Parameters<typeof getEmbeddedCanvasWheelDecision>[0]> = {}) {
  return {
    scrollTop: 0,
    scrollLeft: 0,
    scrollHeight: 200,
    clientHeight: 100,
    scrollWidth: 100,
    clientWidth: 100,
    ...overrides,
  };
}

test("embedded wheel bubbles to tldraw when the shape is not interactive", () => {
  const decision = getEmbeddedCanvasWheelDecision(scrollArea(), {
    deltaX: 0,
    deltaY: 40,
    ctrlKey: false,
    metaKey: false,
    interactive: false,
  });

  assert.equal(decision.shouldStopPropagation, false);
  assert.equal(decision.shouldPreventDefault, false);
});

test("embedded wheel is captured only while an interactive area can scroll internally", () => {
  const decision = getEmbeddedCanvasWheelDecision(scrollArea(), {
    deltaX: 0,
    deltaY: 40,
    ctrlKey: false,
    metaKey: false,
    interactive: true,
  });

  assert.equal(decision.shouldStopPropagation, true);
  assert.equal(decision.shouldPreventDefault, false);
});

test("embedded wheel bubbles at the internal scroll boundary", () => {
  const decision = getEmbeddedCanvasWheelDecision(
    scrollArea({
      scrollTop: 100,
    }),
    {
      deltaX: 0,
      deltaY: 40,
      ctrlKey: false,
      metaKey: false,
      interactive: true,
    },
  );

  assert.equal(decision.shouldStopPropagation, false);
});

test("horizontal embedded wheel prevents browser navigation without blocking canvas pan", () => {
  const decision = getEmbeddedCanvasWheelDecision(scrollArea(), {
    deltaX: 30,
    deltaY: 0,
    ctrlKey: false,
    metaKey: false,
    interactive: false,
  });

  assert.equal(decision.shouldPreventDefault, true);
  assert.equal(decision.shouldStopPropagation, false);
});
