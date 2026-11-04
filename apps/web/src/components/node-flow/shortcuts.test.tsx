import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowShortcuts } = await import("./shortcuts");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const closes: number[] = [];

function renderShortcuts() {
  render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowShortcuts, { onClose: () => closes.push(1) }),
    ),
  );
}

beforeEach(() => {
  closes.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(async () => {
  // Radix/floating-ui positions the popover in an async effect that can still touch window after
  // unmount. There is no exposed promise to await here, so wait an empirical 100ms (> a frame)
  // before closing the fake window; bump this if a slower CI ever reports window-after-restore.
  await new Promise((resolve) => setTimeout(resolve, 100));
  dom.restore();
});

test("shortcuts popover shows the key rows and close paths", () => {
  renderShortcuts();
  const popover = screen.getByLabelText("Keyboard shortcuts");
  assert.ok(popover);
  for (const label of [
    "Delete",
    "Undo",
    "Redo",
    "Stack",
    "Search nodes",
    "Cut",
    "Toggle Agent",
    "Voice input",
  ]) {
    assert.ok(screen.getByText(label), label);
  }
  const rows = window.document.querySelectorAll(".nf-workbench-shortcut-row");
  assert.ok(rows.length >= 10);
  const unavailable = [
    ...window.document.querySelectorAll('.nf-workbench-shortcut-row[aria-disabled="true"]'),
  ];
  assert.equal(unavailable.length, 9);
  for (const label of ["Stack", "Search nodes", "Cut", "Toggle Agent", "Voice input"]) {
    const row = screen.getByText(label).closest(".nf-workbench-shortcut-row");
    assert.ok(row, label);
    assert.equal(row.getAttribute("aria-disabled"), "true", label);
  }
  for (const label of ["Delete", "Undo", "Redo", "Copy", "Paste", "Multi-select", "Zoom in"]) {
    const row = screen.getByText(label).closest(".nf-workbench-shortcut-row");
    assert.ok(row, label);
    assert.notEqual(row.getAttribute("aria-disabled"), "true", label);
  }
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  assert.deepEqual(closes, [1]);
  fireEvent.keyDown(window.document.body, { key: "Escape" });
  assert.deepEqual(closes, [1, 1]);
});
