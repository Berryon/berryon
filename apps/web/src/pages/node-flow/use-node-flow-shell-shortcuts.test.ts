import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { renderHook, cleanup, fireEvent } = await import("@testing-library/react");
const { getNodeFlowShellCommand, useNodeFlowShellShortcuts } = await import(
  "./use-node-flow-shell-shortcuts"
);
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});
after(() => dom.restore());

const press = (key: string, init: Partial<KeyboardEvent> = {}) =>
  getNodeFlowShellCommand({
    key,
    code: "",
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    ...init,
  });

test("the shell uses the design canvas keys and leaves browser and editor keys alone", () => {
  assert.equal(press("/", { metaKey: true }), "toggle-agent");
  assert.equal(press("/", { ctrlKey: true }), "toggle-agent");
  assert.equal(press("v"), "select");
  assert.equal(press("H"), "hand");
  assert.equal(press("c"), "comment");
  assert.equal(press("c", { metaKey: true }), null);
  assert.equal(press("!", { shiftKey: true, code: "Digit1" }), "fit");
  assert.equal(press("?", { shiftKey: true, code: "Slash" }), "shortcuts");
  assert.equal(press("f", { metaKey: true }), "search");
  assert.equal(press("v", { metaKey: true }), null);
  assert.equal(press("f", { metaKey: true, shiftKey: true }), null);
  assert.equal(press("z", { metaKey: true }), null);
});

test("typing never switches tools, but the Agent can be toggled from inside any panel", () => {
  const commands: string[] = [];
  renderHook(() => useNodeFlowShellShortcuts((command) => commands.push(command)));
  const panel = document.createElement("aside");
  panel.addEventListener("keydown", (event) => event.stopPropagation());
  const input = document.createElement("textarea");
  panel.append(input);
  document.body.append(panel);
  fireEvent.keyDown(input, { key: "v" });
  fireEvent.keyDown(input, { key: "f", metaKey: true });
  assert.deepEqual(commands, []);
  fireEvent.keyDown(input, { key: "/", metaKey: true });
  fireEvent.keyDown(document.body, { key: "h" });
  fireEvent.keyDown(document.body, { key: "h", repeat: true });
  assert.deepEqual(commands, ["toggle-agent", "hand"]);
});

test("an open menu or dialog keeps its keys", () => {
  const commands: string[] = [];
  renderHook(() => useNodeFlowShellShortcuts((command) => commands.push(command)));
  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  dialog.dataset.state = "open";
  document.body.append(dialog);
  fireEvent.keyDown(document.body, { key: "h" });
  fireEvent.keyDown(document.body, { key: "/", metaKey: true });
  assert.deepEqual(commands, []);
});
