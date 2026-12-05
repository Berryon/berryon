import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowNodeTitle } = await import("./node-title");
const { NodeFlowUIProvider } = await import("./context");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const updates: { nodeId: string; title: string }[] = [];
const draftDirty: boolean[] = [];
const ui = {
  onUpdateNode: (nodeId: string, update: { title?: string }) => {
    if (update.title !== undefined) updates.push({ nodeId, title: update.title });
    return true;
  },
  onUncommittedDraftChange: (dirty: boolean) => {
    draftDirty.push(dirty);
  },
};

function renderTitle(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      NodeFlowUIProvider,
      { value: ui as never },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowNodeTitle, {
          nodeId: "node-1",
          title: "Node title",
          fallback: "Untitled",
          selected: true,
          disabled: false,
          ...overrides,
        } as never),
      ),
    ),
  );
}

function titleInput() {
  return screen.getByRole("textbox", { name: "Node title" }) as HTMLInputElement;
}

beforeEach(() => {
  updates.length = 0;
  draftDirty.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("selected node shows the title input with the current value", () => {
  renderTitle();
  assert.equal(titleInput().value, "Node title");
});

test("enter leaves saving to the blur commit", () => {
  renderTitle();
  const input = titleInput();
  fireEvent.change(input, { target: { value: "Changed title" } });
  fireEvent.keyDown(input, { key: "Enter" });
  assert.deepEqual(updates, []);
  fireEvent.blur(input);
  assert.deepEqual(updates, [{ nodeId: "node-1", title: "Changed title" }]);
});

test("escape cancels the edit and a later blur does not save", () => {
  renderTitle();
  const input = titleInput();
  fireEvent.change(input, { target: { value: "Changed title" } });
  // fireEvent returns false when the handler called preventDefault: the canvas must not
  // deselect (which would blur and save the draft).
  assert.equal(fireEvent.keyDown(input, { key: "Escape" }), false);
  assert.deepEqual(updates, []);
  // The input stays open with the accepted title instead of unmounting via deselection.
  assert.ok(screen.getByRole("textbox", { name: "Node title" }));
  assert.equal(titleInput().value, "Node title");
  assert.equal(draftDirty.at(-1), false);
  fireEvent.blur(titleInput());
  assert.deepEqual(updates, []);
});

test("blur saves a changed title", () => {
  renderTitle();
  const input = titleInput();
  fireEvent.change(input, { target: { value: "Saved title" } });
  fireEvent.blur(input);
  assert.deepEqual(updates, [{ nodeId: "node-1", title: "Saved title" }]);
});

test("disabled title input is disabled", () => {
  renderTitle({ disabled: true });
  assert.equal(titleInput().disabled, true);
});

test("editing again after a cancel still saves on blur", () => {
  renderTitle();
  const input = titleInput();
  fireEvent.change(input, { target: { value: "Discarded" } });
  fireEvent.keyDown(input, { key: "Escape" });
  fireEvent.focus(titleInput());
  fireEvent.change(titleInput(), { target: { value: "Second try" } });
  fireEvent.blur(titleInput());
  assert.deepEqual(updates, [{ nodeId: "node-1", title: "Second try" }]);
});

test("escape during IME composition does not cancel the edit", () => {
  renderTitle();
  const input = titleInput();
  fireEvent.change(input, { target: { value: "Composing" } });
  fireEvent.compositionStart(input);
  fireEvent.keyDown(input, { key: "Escape", isComposing: true });
  assert.deepEqual(updates, []);
  assert.equal(titleInput().value, "Composing");
  assert.ok(screen.getByRole("textbox", { name: "Node title" }));
  fireEvent.compositionEnd(input, { target: { value: "Composing" } });
  fireEvent.blur(titleInput());
  assert.deepEqual(updates, [{ nodeId: "node-1", title: "Composing" }]);
});
