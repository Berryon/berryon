import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { NODE_FLOW_TEXT_LIMIT } = await import("./text-document");
const { NodeFlowUIProvider } = await import("./context");
const { NodeFlowTextEditor } = await import("./text-editor");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: unknown[] = [];
function renderEditor(text = "Hello text", overrides: Record<string, unknown> = {}) {
  const document = createNodeFlowDocument();
  const node = createNodeFlowNode("text", { x: 0, y: 0 }, { id: "t1", title: "Text" });
  node.text = text;
  document.nodes.push(node);
  const ui = {
    document,
    disabled: false,
    onUpdateNode: (id: string, patch: { text?: string }) => {
      calls.push(`update:${id}:${patch.text ?? ""}`);
      return true;
    },
    onOpenSubjectCreate: () => {},
    onUncommittedDraftChange: (dirty: boolean) => calls.push(`dirty:${dirty}`),
    ...overrides,
  };
  return render(
    React.createElement(
      NodeFlowUIProvider,
      { value: ui as never },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowTextEditor, {
          node,
          onClose: () => calls.push("close"),
        } as never),
      ),
    ),
  );
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("renders the text dialog with its content and formatting toolbar", async () => {
  renderEditor();
  const textbox = await waitFor(() =>
    screen.getByRole("textbox", { name: nodeFlowEn.p1.textContent }),
  );
  assert.match(textbox.textContent ?? "", /Hello text/);
  assert.ok(screen.getByText(nodeFlowEn.p1.textEditorDescription));
  const toolbar = screen.getByRole("toolbar", { name: nodeFlowEn.p1.textFormatting });
  assert.equal(toolbar.querySelectorAll("button").length, 10);
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.p1.backToCanvas }));
});

test("the back button closes the editor after a clean commit", async () => {
  renderEditor();
  const back = await waitFor(() =>
    screen.getByRole("button", { name: nodeFlowEn.p1.backToCanvas }),
  );
  fireEvent.click(back);
  assert.ok(calls.includes("close"));
  // The untouched draft reports clean, commits nothing and closes.
  assert.ok(calls.includes("dirty:false"));
  assert.equal(
    calls.some((call) => String(call).startsWith("update:")),
    false,
  );
});

test("Escape closes the dialog", async () => {
  renderEditor();
  const textbox = await waitFor(() =>
    screen.getByRole("textbox", { name: nodeFlowEn.p1.textContent }),
  );
  fireEvent.keyDown(textbox, { key: "Escape" });
  await waitFor(() => assert.ok(calls.includes("close")));
});

test("formatting buttons are frozen in the current editor", async () => {
  renderEditor();
  await waitFor(() => screen.getByRole("toolbar", { name: nodeFlowEn.p1.textFormatting }));
  const buttons = screen
    .getByRole("toolbar", { name: nodeFlowEn.p1.textFormatting })
    .querySelectorAll("button");
  assert.equal(buttons.length, 10);
  for (const button of buttons) assert.equal((button as HTMLButtonElement).disabled, true);
});

test("text above the limit shows the length alert", async () => {
  renderEditor("x".repeat(NODE_FLOW_TEXT_LIMIT + 1));
  const alert = await waitFor(() => screen.getByRole("alert"));
  assert.match(alert.textContent ?? "", new RegExp(String(NODE_FLOW_TEXT_LIMIT)));
});

test("text exactly at the limit does not show the alert", async () => {
  renderEditor("x".repeat(NODE_FLOW_TEXT_LIMIT));
  await waitFor(() => screen.getByRole("textbox", { name: nodeFlowEn.p1.textContent }));
  assert.equal(screen.queryByRole("alert"), null);
});
