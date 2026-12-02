import assert from "node:assert/strict";
import test from "node:test";
import { queryContentState } from "./query-content-state";

test("the picker waits for a successful empty result and keeps it across background errors", () => {
  assert.equal(queryContentState(undefined, false), "loading");
  assert.equal(queryContentState(undefined, true), "error");
  assert.equal(queryContentState({ items: [] }, false), "ready");
  assert.equal(queryContentState({ items: [] }, true), "ready");
});

test("an unresolved membership cannot be presented as a free plan", () => {
  assert.equal(queryContentState(undefined, false), "loading");
  assert.equal(queryContentState(null, true), "error");
  assert.equal(queryContentState("free", false), "ready");
  assert.equal(queryContentState("pro", true), "ready");
});
