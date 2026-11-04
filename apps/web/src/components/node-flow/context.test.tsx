import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, render, screen } = await import("@testing-library/react");
const { NodeFlowUIProvider, useNodeFlowUI } = await import("./context");

const document = createNodeFlowDocument();
const value = {
  document,
  disabled: true,
  busy: false,
} as never;

function Reader() {
  const ui = useNodeFlowUI();
  return React.createElement(
    "span",
    { "data-testid": "reader" },
    `${ui.document.revision}:${ui.disabled}`,
  );
}

beforeEach(() => cleanup());
afterEach(() => cleanup());
after(() => dom.restore());

test("the hook throws when rendered outside a provider", () => {
  assert.throws(() => render(React.createElement(Reader)), /NodeFlowUIProvider is required/);
});

test("the provider exposes its context value", () => {
  render(React.createElement(NodeFlowUIProvider, { value }, React.createElement(Reader)));
  assert.equal(screen.getByTestId("reader").textContent, "0:true");
});

test("a nested provider overrides the outer value", () => {
  const inner = { document, disabled: false } as never;
  render(
    React.createElement(
      NodeFlowUIProvider,
      { value },
      React.createElement(NodeFlowUIProvider, { value: inner }, React.createElement(Reader)),
    ),
  );
  assert.equal(screen.getByTestId("reader").textContent, "0:false");
});
