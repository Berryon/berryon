import assert from "node:assert/strict";
import test from "node:test";
import { installDomTestGlobals } from "./dom-test-setup";
import { shouldDeferImageToolKey } from "./interaction-keys";

test("Escape belongs to the top layer before and after focus transfers from Studio", (t) => {
  const dom = installDomTestGlobals();
  t.after(() => dom.restore());
  const makeEscape = () => new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
  for (const role of ["dialog", "alertdialog", "listbox", "menu"]) {
    const layer = document.createElement("div");
    layer.setAttribute("role", role);
    layer.dataset.state = "open";
    document.body.append(layer);
    assert.equal(shouldDeferImageToolKey(makeEscape()), true);
    const event = makeEscape();
    layer.dispatchEvent(event);
    layer.remove();
    assert.equal(shouldDeferImageToolKey(event), true);
    assert.equal(shouldDeferImageToolKey(makeEscape()), false);
  }
  const handled = makeEscape();
  handled.preventDefault();
  assert.equal(shouldDeferImageToolKey(handled), true);
  assert.equal(
    shouldDeferImageToolKey(new KeyboardEvent("keydown", { key: "Escape", isComposing: true })),
    true,
  );
});
