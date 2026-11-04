import assert from "node:assert/strict";
import test from "node:test";
import { installDomTestGlobals } from "./dom-test-setup";

test("installDomTestGlobals restores every injected global after restore", () => {
  const keys = [
    "window",
    "document",
    "matchMedia",
    "getComputedStyle",
    "requestAnimationFrame",
    "cancelAnimationFrame",
    "NodeFilter",
    "customElements",
  ] as const;
  const before = new Map(
    keys.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  );

  const dom = installDomTestGlobals();
  assert.equal(typeof globalThis.matchMedia, "function");
  assert.equal(typeof globalThis.NodeFilter, "object");
  dom.restore();

  for (const key of keys) {
    const previous = before.get(key);
    const current = Object.getOwnPropertyDescriptor(globalThis, key);
    if (previous) {
      assert.ok(current, `${key} should be restored`);
      assert.equal(current.value, previous.value, `${key} value`);
    } else {
      assert.equal(current, undefined, `${key} should be deleted`);
    }
  }
});
