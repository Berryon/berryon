import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowWorkbenchTitle } = await import("./workbench-title");
const { NodeFlowUIProvider } = await import("./context");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const commits: string[] = [];
const ui = { onUncommittedDraftChange: () => {} };

function renderTitle(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      NodeFlowUIProvider,
      { value: ui as never },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowWorkbenchTitle, {
          title: "My canvas",
          projectId: "project-1",
          onCommit: (value: string) => {
            commits.push(value);
            return true;
          },
          outcome: null,
          ...overrides,
        } as never),
      ),
    ),
  );
}

function titleButton() {
  return screen.getByRole("button", { name: "Rename canvas" });
}

beforeEach(() => {
  commits.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("workbench title shows the title in idle mode", () => {
  renderTitle();
  assert.equal(titleButton().textContent, "My canvas");
});

test("disabled workbench title disables the idle button", () => {
  renderTitle({ disabled: true });
  assert.equal((titleButton() as HTMLButtonElement).disabled, true);
});

test("clicking the title enters edit mode and commits on Enter", () => {
  renderTitle();
  fireEvent.click(titleButton());
  const input = screen.getByRole("textbox", { name: "Rename canvas" }) as HTMLInputElement;
  assert.equal(input.value, "My canvas");
  fireEvent.change(input, { target: { value: "Renamed canvas" } });
  fireEvent.keyDown(input, { key: "Enter" });
  assert.deepEqual(commits, ["Renamed canvas"]);
  assert.equal(screen.queryByRole("textbox", { name: "Rename canvas" }), null);
  assert.equal(titleButton().textContent, "My canvas");
});

test("escape cancels the edit without committing", () => {
  renderTitle();
  fireEvent.click(titleButton());
  const input = screen.getByRole("textbox", { name: "Rename canvas" }) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "Discarded" } });
  fireEvent.keyDown(input, { key: "Escape" });
  assert.deepEqual(commits, []);
  assert.equal(screen.queryByRole("textbox", { name: "Rename canvas" }), null);
  assert.equal(titleButton().textContent, "My canvas");
  // Re-entering after Escape must show the committed title again.
  fireEvent.click(titleButton());
  const reopened = screen.getByRole("textbox", { name: "Rename canvas" }) as HTMLInputElement;
  assert.equal(reopened.value, "My canvas");
});

test("a rejected save surfaces the error and keeps the draft visible", () => {
  renderTitle({
    onCommit: (value: string) => {
      commits.push(value);
      return false;
    },
  });
  fireEvent.click(titleButton());
  const input = screen.getByRole("textbox", { name: "Rename canvas" }) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "Rejected title" } });
  fireEvent.keyDown(input, { key: "Enter" });
  assert.deepEqual(commits, ["Rejected title"]);
  assert.ok(screen.getByRole("alert"));
});

test("escape clears a rejected save error and restores the title", () => {
  renderTitle({
    onCommit: () => false,
  });
  fireEvent.click(titleButton());
  const input = screen.getByRole("textbox", { name: "Rename canvas" }) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "Rejected title" } });
  fireEvent.keyDown(input, { key: "Enter" });
  assert.ok(screen.getByRole("alert"));
  fireEvent.keyDown(input, { key: "Escape" });
  assert.equal(screen.queryByRole("alert"), null);
  assert.equal(screen.queryByRole("textbox", { name: "Rename canvas" }), null);
  assert.equal(titleButton().textContent, "My canvas");
});

test("escape during IME composition does not cancel the edit", () => {
  renderTitle();
  fireEvent.click(titleButton());
  const input = screen.getByRole("textbox", { name: "Rename canvas" }) as HTMLInputElement;
  fireEvent.compositionStart(input);
  fireEvent.keyDown(input, { key: "Escape", isComposing: true });
  assert.deepEqual(commits, []);
  assert.ok(screen.getByRole("textbox", { name: "Rename canvas" }));
  fireEvent.compositionEnd(input, { target: { value: "My canvas" } });
});
