import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowTextBody } = await import("./text-node");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: number[] = [];

function renderBody(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowTextBody, {
        text: "First paragraph",
        disabled: false,
        scrollable: false,
        onEdit: () => calls.push(1),
        ...overrides,
      } as never),
    ),
  );
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("renders paragraphs split on blank lines", () => {
  const { container } = renderBody({ text: "Line one\nline two\n\nSecond paragraph" });
  const paragraphs = container.querySelectorAll(".nf-text-content p");
  assert.equal(paragraphs.length, 2);
  assert.match(paragraphs[0]?.textContent ?? "", /Line one/);
  assert.ok(paragraphs[0]?.querySelector("br"));
  assert.equal(paragraphs[1]?.textContent, "Second paragraph");
});

test("empty text shows the placeholder", () => {
  const { container } = renderBody({ text: "" });
  assert.equal(
    container.querySelector(".nf-text-empty")?.textContent,
    nodeFlowEn.p1.textPlaceholder,
  );
});

test("double click requests editing", () => {
  const { container } = renderBody();
  fireEvent.doubleClick(container.querySelector(".nf-text-body") as Element);
  assert.deepEqual(calls, [1]);
});

test("enter and space request editing", () => {
  const { container } = renderBody();
  const body = container.querySelector(".nf-text-body") as Element;
  fireEvent.keyDown(body, { key: "Enter" });
  fireEvent.keyDown(body, { key: " " });
  assert.deepEqual(calls, [1, 1]);
});

test("disabled bodies ignore pointer and keyboard editing", () => {
  const { container } = renderBody({ disabled: true });
  const body = container.querySelector(".nf-text-body") as HTMLElement;
  assert.equal(body.getAttribute("aria-disabled"), "true");
  assert.equal(body.tabIndex, -1);
  fireEvent.doubleClick(body);
  fireEvent.keyDown(body, { key: "Enter" });
  fireEvent.keyDown(body, { key: " " });
  assert.deepEqual(calls, []);
});

test("composing enter does not request editing", () => {
  const { container } = renderBody();
  const body = container.querySelector(".nf-text-body") as Element;
  fireEvent.keyDown(body, { key: "Enter", isComposing: true });
  fireEvent.keyDown(body, { key: "Enter", keyCode: 229 });
  assert.deepEqual(calls, []);
});

test("scrollable bodies guard ctrl+wheel zoom while plain bodies do not", () => {
  const { container } = renderBody({ scrollable: true });
  const body = container.querySelector(".nf-text-body") as Element;
  assert.match(body.className, /nowheel/);
  const guarded = new dom.window.MouseEvent("wheel", {
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  body.dispatchEvent(guarded as unknown as Event);
  assert.equal(guarded.defaultPrevented, true);
  cleanup();
  const plain = renderBody({ scrollable: false });
  const unguarded = new dom.window.MouseEvent("wheel", {
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  plain.container.querySelector(".nf-text-body")?.dispatchEvent(unguarded as unknown as Event);
  assert.equal(unguarded.defaultPrevented, false);
});
