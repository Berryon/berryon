import assert from "node:assert/strict";
import test from "node:test";
import { nextNodeFlowContextMenuIndex } from "./node-flow-context-menu.ts";

function navigation(count: number, current: number | null, available: readonly boolean[]) {
  return { count, current, available };
}

test("ArrowDown moves to the next enabled row and skips disabled rows", () => {
  const state = navigation(4, 0, [true, false, false, true]);
  assert.equal(nextNodeFlowContextMenuIndex(state, 1), 3);
  assert.equal(nextNodeFlowContextMenuIndex(navigation(4, 0, [true, false, true, true]), 1), 2);
});

test("ArrowUp moves to the previous enabled row and skips disabled rows", () => {
  assert.equal(nextNodeFlowContextMenuIndex(navigation(4, 3, [true, false, true, true]), -1), 2);
  assert.equal(nextNodeFlowContextMenuIndex(navigation(4, 1, [false, true, false, true]), -1), 3);
});

test("navigation wraps around in both directions", () => {
  assert.equal(nextNodeFlowContextMenuIndex(navigation(3, 2, [true, true, true]), 1), 0);
  assert.equal(nextNodeFlowContextMenuIndex(navigation(3, 0, [true, true, true]), -1), 2);
});

test("with no highlight, ArrowDown starts at the first enabled row", () => {
  assert.equal(nextNodeFlowContextMenuIndex(navigation(4, null, [false, true, false, true]), 1), 1);
});

test("with no highlight, ArrowUp starts at the last enabled row", () => {
  assert.equal(nextNodeFlowContextMenuIndex(navigation(4, null, [true, true, true, false]), -1), 2);
});

test("every row disabled or an empty menu reports no target", () => {
  assert.equal(nextNodeFlowContextMenuIndex(navigation(3, 0, [false, false, false]), 1), null);
  assert.equal(nextNodeFlowContextMenuIndex(navigation(3, null, [false, false, false]), -1), null);
  assert.equal(nextNodeFlowContextMenuIndex(navigation(0, null, []), 1), null);
  assert.equal(nextNodeFlowContextMenuIndex(navigation(0, null, []), -1), null);
});

test("inconsistent or out-of-range input is rejected defensively", () => {
  assert.equal(nextNodeFlowContextMenuIndex(navigation(3, 0, [true, true]), 1), null);
  assert.equal(nextNodeFlowContextMenuIndex(navigation(3, 3, [true, true, true]), 1), null);
  assert.equal(nextNodeFlowContextMenuIndex(navigation(3, -1, [true, true, true]), -1), null);
  assert.equal(nextNodeFlowContextMenuIndex(navigation(3, 1.5, [true, true, true]), 1), null);
});

test("a single enabled row stays highlighted in both directions", () => {
  assert.equal(nextNodeFlowContextMenuIndex(navigation(1, null, [true]), 1), 0);
  assert.equal(nextNodeFlowContextMenuIndex(navigation(1, null, [true]), -1), 0);
});
