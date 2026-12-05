import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowSaveStatus } = await import("./save-status");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const retries: number[] = [];

function renderStatus(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowSaveStatus, {
        failed: true,
        onRetry: () => retries.push(1),
        portalContainer: window.document.body,
        ...overrides,
      } as never),
    ),
  );
}

beforeEach(() => {
  retries.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("save status renders nothing while saving is healthy", () => {
  const { container } = renderStatus({ failed: false });
  assert.equal(container.innerHTML, "");
});

test("failure shows the retry trigger and reports retries", () => {
  renderStatus();
  const trigger = screen.getByRole("button", { name: "Save failed" });
  fireEvent.click(trigger);
  assert.equal(retries.length, 1);
});

test("opening the failure popover explains the save problem", () => {
  renderStatus();
  const trigger = screen.getByRole("button", { name: "Save failed" });
  fireEvent.pointerDown(trigger);
  fireEvent.click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.ok(screen.getByRole("dialog"));
  assert.ok(screen.getAllByText("Save failed").length >= 1);
  assert.ok(screen.getByText("Unable to sync changes. Please try again later."));
});

test("no portal container keeps the trigger without the popover body", () => {
  renderStatus({ portalContainer: null });
  const trigger = screen.getByRole("button", { name: "Save failed" });
  fireEvent.click(trigger);
  assert.equal(retries.length, 1);
  assert.ok(screen.getByRole("button", { name: "Save failed" }));
  assert.equal(screen.queryByText("Unable to sync changes. Please try again later."), null);
});
