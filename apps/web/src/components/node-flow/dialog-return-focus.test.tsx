import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, renderHook } = await import("@testing-library/react");
const { useNodeFlowDialogReturnFocus } = await import("./dialog-return-focus");

after(() => {
  cleanup();
  dom.restore();
});

function canvas() {
  const node = document.createElement("div");
  node.className = "react-flow__node";
  node.dataset.id = "node 1";
  node.tabIndex = 0;
  const opener = document.createElement("button");
  node.append(opener);
  document.body.append(node);
  return { node, opener };
}

test("closing returns focus to the element that opened the dialog", () => {
  const { node, opener } = canvas();
  opener.focus();
  const hook = renderHook(({ open }) => useNodeFlowDialogReturnFocus(open, "node 1"), {
    initialProps: { open: false },
  });
  hook.rerender({ open: true });
  // Radix moves focus into the dialog after the opener was recorded.
  const inside = document.createElement("input");
  document.body.append(inside);
  inside.focus();
  const event = new Event("focusScope.autoFocusOnUnmount", { cancelable: true });
  hook.result.current(event);
  assert.equal(event.defaultPrevented, true);
  assert.ok(document.activeElement === opener, "focus is on opener");
  hook.unmount();
  node.remove();
  inside.remove();
});

test("an opener that re-rendered away hands focus to its node", () => {
  const { node, opener } = canvas();
  opener.focus();
  const hook = renderHook(() => useNodeFlowDialogReturnFocus(true, "node 1"));
  opener.remove();
  hook.result.current(new Event("focusScope.autoFocusOnUnmount", { cancelable: true }));
  assert.ok(document.activeElement === node, "focus is on node");
  hook.unmount();
  node.remove();
});

test("a dialog that opened meanwhile keeps focus when the first one finishes closing", () => {
  const { node, opener } = canvas();
  opener.focus();
  const hook = renderHook(() => useNodeFlowDialogReturnFocus(true, "node 1"));
  const next = document.createElement("div");
  next.setAttribute("role", "dialog");
  const field = document.createElement("input");
  next.append(field);
  document.body.append(next);
  field.focus();
  const event = new Event("focusScope.autoFocusOnUnmount", { cancelable: true });
  hook.result.current(event);
  assert.equal(event.defaultPrevented, true);
  assert.ok(document.activeElement === field, "focus is on field");
  // The remembered opener is forgotten, so a later close cannot pull focus back to it either.
  next.remove();
  hook.result.current(new Event("focusScope.autoFocusOnUnmount", { cancelable: true }));
  assert.ok(document.activeElement !== opener, "focus is not on opener");
  hook.unmount();
  node.remove();
});

test("an opener that can no longer take focus hands focus to its node", () => {
  const { node, opener } = canvas();
  opener.focus();
  const hook = renderHook(() => useNodeFlowDialogReturnFocus(true, "node 1"));
  // The dialog took focus and unmounted, then the opener became unfocusable meanwhile.
  opener.blur();
  opener.disabled = true;
  hook.result.current(new Event("focusScope.autoFocusOnUnmount", { cancelable: true }));
  assert.ok(document.activeElement === node, "focus is on node");
  hook.unmount();
  node.remove();
});
