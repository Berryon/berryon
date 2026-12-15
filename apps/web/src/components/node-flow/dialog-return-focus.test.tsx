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
  assert.equal(document.activeElement, opener);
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
  assert.equal(document.activeElement, node);
  hook.unmount();
  node.remove();
});
