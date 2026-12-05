import assert from "node:assert/strict";
import test from "node:test";
import { isComposingKey } from "./ime-keyboard";

const editorExitKeys = [
  { key: "Enter", keyCode: 13 },
  { key: "Escape", keyCode: 27 },
];

for (const event of editorExitKeys) {
  test(`composing ${event.key} keeps the editor open`, () => {
    assert.equal(isComposingKey({ ...event, isComposing: true }), true);
  });

  test(`${event.key} with IME keyCode 229 stays protected after isComposing clears`, () => {
    assert.equal(isComposingKey({ ...event, isComposing: false, keyCode: 229 }), true);
  });

  test(`normal ${event.key} still permits completion or dismissal`, () => {
    assert.equal(isComposingKey({ ...event, isComposing: false }), false);
  });
}
