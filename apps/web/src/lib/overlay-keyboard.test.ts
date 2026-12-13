import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import {
  hasOpenOverlaySurface,
  hasOpenRadixOverlay,
  isEditableKeyboardTarget,
  OPEN_RADIX_OVERLAY_SELECTOR,
  ownsOverlayKeyboard,
} from "./overlay-keyboard";

const dom = installDomTestGlobals();
afterEach(() => document.body.replaceChildren());
after(() => dom.restore());

test("isEditableKeyboardTarget recognizes native inputs, selects, contentEditable, and stubs", () => {
  assert.equal(isEditableKeyboardTarget(null), false);
  assert.equal(isEditableKeyboardTarget(document.createElement("button")), false);
  assert.equal(isEditableKeyboardTarget(document.createElement("input")), true);
  assert.equal(isEditableKeyboardTarget(document.createElement("textarea")), true);
  assert.equal(isEditableKeyboardTarget(document.createElement("select")), true);

  const editable = document.createElement("div");
  editable.setAttribute("contenteditable", "plaintext-only");
  assert.equal(isEditableKeyboardTarget(editable), true);

  const emptyAttrEditable = document.createElement("div");
  emptyAttrEditable.setAttribute("contenteditable", "");
  assert.equal(isEditableKeyboardTarget(emptyAttrEditable), true);

  assert.equal(isEditableKeyboardTarget({ tagName: "textarea" }), true);
});

test("ownsOverlayKeyboard detects roles, expanded triggers, and explicit boundaries", () => {
  assert.equal(ownsOverlayKeyboard(null), false);
  const plain = document.createElement("button");
  document.body.appendChild(plain);
  assert.equal(ownsOverlayKeyboard(plain), false);

  for (const role of ["menu", "dialog", "alertdialog", "listbox"]) {
    const container = document.createElement("div");
    container.setAttribute("role", role);
    const child = document.createElement("button");
    container.appendChild(child);
    document.body.appendChild(container);
    assert.equal(ownsOverlayKeyboard(child), true, `${role} child must own keyboard`);
    container.remove();
  }

  const trigger = document.createElement("button");
  trigger.setAttribute("aria-haspopup", "menu");
  trigger.setAttribute("aria-expanded", "false");
  assert.equal(ownsOverlayKeyboard(trigger), false);
  trigger.setAttribute("aria-expanded", "true");
  assert.equal(ownsOverlayKeyboard(trigger), true);

  const surface = document.createElement("div");
  surface.setAttribute("data-canvas-shortcuts", "off");
  const inner = document.createElement("span");
  surface.appendChild(inner);
  assert.equal(ownsOverlayKeyboard(inner), true);
});

test("hasOpenRadixOverlay and hasOpenOverlaySurface distinguish Radix overlays and custom surfaces", () => {
  assert.equal(hasOpenRadixOverlay(), false);
  assert.equal(hasOpenOverlaySurface(), false);

  const custom = document.createElement("div");
  custom.setAttribute("data-canvas-shortcuts", "off");
  document.body.appendChild(custom);
  assert.equal(hasOpenRadixOverlay(), false);
  assert.equal(hasOpenOverlaySurface(), true);
  custom.remove();

  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  dialog.dataset.state = "closed";
  document.body.appendChild(dialog);
  assert.equal(hasOpenRadixOverlay(), false);
  assert.equal(hasOpenOverlaySurface(), false);

  dialog.dataset.state = "open";
  assert.equal(Boolean(document.querySelector(OPEN_RADIX_OVERLAY_SELECTOR)), true);
  assert.equal(hasOpenRadixOverlay(), true);
  assert.equal(hasOpenOverlaySurface(), true);
});
