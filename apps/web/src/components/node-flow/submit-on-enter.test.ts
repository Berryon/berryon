import assert from "node:assert/strict";
import test from "node:test";
import { submitOnEnter } from "./submit-on-enter";

function press(overrides: Record<string, unknown> = {}, native: Record<string, unknown> = {}) {
  let submitted = 0;
  let prevented = false;
  submitOnEnter(
    {
      key: "Enter",
      shiftKey: false,
      repeat: false,
      nativeEvent: { isComposing: false, keyCode: 13, ...native } as KeyboardEvent,
      preventDefault: () => {
        prevented = true;
      },
      ...overrides,
    },
    () => {
      submitted += 1;
    },
  );
  return { submitted, prevented };
}

test("Enter submits once while held and Shift+Enter stays a new line", () => {
  assert.deepEqual(press(), { submitted: 1, prevented: true });
  assert.deepEqual(press({ repeat: true }), { submitted: 0, prevented: true });
  assert.deepEqual(press({ shiftKey: true }), { submitted: 0, prevented: false });
  assert.deepEqual(press({ key: "a" }), { submitted: 0, prevented: false });
});

test("Enter that confirms an IME candidate never submits", () => {
  assert.deepEqual(press({}, { isComposing: true }), { submitted: 0, prevented: false });
  assert.deepEqual(press({}, { keyCode: 229 }), { submitted: 0, prevented: false });
});
