import assert from "node:assert/strict";
import test from "node:test";
import { shouldSubmitHomePrompt } from "./home-prompt-panel-utils";

test("Enter obeys disabled state, composition, repeat and Shift guards", () => {
  const event = { key: "Enter", shiftKey: false, isComposing: false, repeat: false };
  assert.equal(shouldSubmitHomePrompt(event, true), true);
  assert.equal(shouldSubmitHomePrompt(event, false), false);
  for (const patch of [
    { isComposing: true },
    { keyCode: 229 },
    { repeat: true },
    { shiftKey: true },
  ]) {
    assert.equal(shouldSubmitHomePrompt({ ...event, ...patch }, true), false);
  }
});
