import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
after(() => dom.restore());

const { createTLStore, defaultBindingUtils, defaultShapeUtils, defaultTools, Editor } =
  await import("tldraw");

test("leaving a canvas stops body key and mouse events reaching the disposed editor", () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const utils = { shapeUtils: defaultShapeUtils, bindingUtils: defaultBindingUtils };
  const editor = new Editor({
    ...utils,
    store: createTLStore(utils),
    tools: defaultTools,
    getContainer: () => container,
  });
  const noRing = "tl-container__no-focus-ring";
  const tab = () => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
  const click = () => document.body.dispatchEvent(new MouseEvent("mousedown"));

  try {
    tab();
    assert.equal(container.classList.contains(noRing), false);
    click();
    assert.equal(container.classList.contains(noRing), true);
  } finally {
    editor.dispose();
    container.remove();
  }

  container.classList.add(noRing);
  tab();
  assert.equal(container.classList.contains(noRing), true);
  container.classList.remove(noRing);
  click();
  assert.equal(container.classList.contains(noRing), false);
});
