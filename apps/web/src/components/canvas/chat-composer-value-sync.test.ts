import assert from "node:assert/strict";
import test from "node:test";
import { planComposerValueSync } from "./chat-composer-value-sync";

test("an external draft write lands even when the editor never emitted an update", () => {
  // Regression: the retry button used to write the store draft while the editor
  // sat empty, and the sync guard dropped it, so the button looked dead.
  const plan = planComposerValueSync({
    lastSyncedValue: "",
    editorText: "",
    value: "Retry: image generation",
  });

  assert.equal(plan.applyValue, true);
  assert.equal(plan.lastSyncedValue, "Retry: image generation");
});

test("editor-originated updates are not echoed back into the editor", () => {
  const plan = planComposerValueSync({
    lastSyncedValue: "",
    editorText: "hello",
    value: "hello",
  });

  assert.equal(plan.applyValue, false);
  assert.equal(plan.lastSyncedValue, "hello");
});

test("the same store value is applied only once", () => {
  const plan = planComposerValueSync({
    lastSyncedValue: "Retry: image generation",
    editorText: "",
    value: "Retry: image generation",
  });

  assert.equal(plan.applyValue, false);
});

test("a value the editor already shows is not rewritten", () => {
  const plan = planComposerValueSync({ lastSyncedValue: null, editorText: "", value: "" });

  assert.equal(plan.applyValue, false);
  assert.equal(plan.lastSyncedValue, "");
});

test("returning to an earlier draft still applies it", () => {
  const plan = planComposerValueSync({
    lastSyncedValue: "cleared",
    editorText: "",
    value: "Retry: image generation",
  });

  assert.equal(plan.applyValue, true);
});
