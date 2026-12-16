import assert from "node:assert/strict";
import test from "node:test";
import { installDomTestGlobals } from "./dom-test-setup";
import {
  isNodeFlowNativePasteKey,
  isNodeFlowShortcutTarget,
  nodeFlowMenuShortcut,
  resolveNodeFlowMenuTargetIds,
} from "./node-flow-keys";

test("Flow allows its own focused menu item and ignores edit fields and other overlays", (t) => {
  const dom = installDomTestGlobals();
  t.after(() => dom.restore());
  const menu = document.createElement("div");
  menu.setAttribute("role", "menu");
  const button = document.createElement("button");
  const input = document.createElement("input");
  menu.append(button, input);
  assert.equal(isNodeFlowShortcutTarget(button), false);
  assert.equal(isNodeFlowShortcutTarget(button, menu), true);
  assert.equal(isNodeFlowShortcutTarget(input, menu), false);
  assert.equal(nodeFlowMenuShortcut(new KeyboardEvent("keydown", { key: "Backspace" })), "delete");
  assert.equal(
    nodeFlowMenuShortcut(new KeyboardEvent("keydown", { key: "z", metaKey: true, shiftKey: true })),
    "redo",
  );
  assert.equal(
    nodeFlowMenuShortcut(new KeyboardEvent("keydown", { key: "d", altKey: true })),
    null,
  );
  // Cmd/Ctrl+V is left to the native paste event instead of the menu's async-clipboard Paste.
  for (const init of [{ metaKey: true }, { ctrlKey: true }]) {
    const event = new KeyboardEvent("keydown", { key: "v", ...init });
    assert.equal(nodeFlowMenuShortcut(event), null);
    assert.equal(isNodeFlowNativePasteKey(event), true);
  }
  assert.equal(isNodeFlowNativePasteKey(new KeyboardEvent("keydown", { key: "v" })), false);
  assert.equal(
    isNodeFlowNativePasteKey(
      new KeyboardEvent("keydown", { key: "v", metaKey: true, altKey: true }),
    ),
    false,
  );
});

test("Flow context menu targets the whole selection when right-clicking inside it, or only the target outside", () => {
  assert.deepEqual(resolveNodeFlowMenuTargetIds("b", ["a", "b", "c"]), ["a", "b", "c"]);
  assert.deepEqual(resolveNodeFlowMenuTargetIds("d", ["a", "b"]), ["d"]);
  assert.deepEqual(resolveNodeFlowMenuTargetIds(undefined, ["a", "b"]), ["a", "b"]);
});
