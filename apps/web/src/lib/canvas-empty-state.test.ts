import assert from "node:assert/strict";
import test from "node:test";
import { shouldShowCanvasEmptyState } from "./canvas-empty-state";

test("shows the empty state after an empty canvas is hydrated", () => {
  assert.equal(
    shouldShowCanvasEmptyState({ shapeCount: 0, hydrated: true, suppressed: false }),
    true,
  );
});

test("hides the empty state when the canvas has a shape", () => {
  assert.equal(
    shouldShowCanvasEmptyState({ shapeCount: 1, hydrated: true, suppressed: false }),
    false,
  );
});

test("hides the empty state before the canvas is hydrated", () => {
  assert.equal(
    shouldShowCanvasEmptyState({ shapeCount: 0, hydrated: false, suppressed: false }),
    false,
  );
});

test("hides the empty state while another initial canvas flow is pending", () => {
  assert.equal(
    shouldShowCanvasEmptyState({ shapeCount: 0, hydrated: true, suppressed: true }),
    false,
  );
});
