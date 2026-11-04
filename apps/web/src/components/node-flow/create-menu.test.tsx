import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowAddMenu } = await import("./create-menu");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: string[] = [];
const baseProps = {
  point: { x: 120, y: 80 },
  variant: "canvas" as const,
  onClose: () => calls.push("close"),
  onCreate: (type: string) => calls.push(`create:${type}`),
  onUpload: () => calls.push("upload"),
};

function renderMenu(overrides: Record<string, unknown> = {}) {
  render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowAddMenu, { ...baseProps, ...overrides }),
    ),
  );
}

function rowByTitle(title: string) {
  return screen.getByText(title).closest('[role="menuitem"]');
}

function activate(element: Element) {
  // happy-dom's fireEvent.click path does not reach Radix Menu.Item.onSelect; dispatch natively.
  element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("canvas create menu lists node rows and creates the clicked type", () => {
  renderMenu();
  assert.ok(screen.getByRole("menu"));
  for (const title of ["Text", "Image", "Video", "Audio"]) {
    assert.ok(screen.getByText(title));
  }
  const imageRow = rowByTitle("Image");
  assert.ok(imageRow);
  activate(imageRow);
  assert.equal(calls[0], "create:image");
  assert.ok(calls.includes("close"));
});

test("canvas create menu marks the 3D row disabled and uploads from the resources row", () => {
  renderMenu();
  const threeD = rowByTitle("3D");
  assert.ok(threeD);
  assert.equal(threeD.getAttribute("aria-disabled"), "true");
  activate(threeD);
  assert.equal(calls.length, 0);
  const upload = rowByTitle("Upload");
  assert.ok(upload);
  activate(upload);
  assert.equal(calls[0], "upload");
  assert.ok(calls.includes("close"));
});

test("port menus show the reference/generate heading and context actions", () => {
  renderMenu({ variant: "output", contextNodeType: "image" });
  assert.ok(screen.getByText("Generate with this node"));
  for (const title of [
    "Generate text",
    "Generate image",
    "Generate video",
    "Generate audio",
    "Image editor",
    "3D",
  ]) {
    assert.ok(screen.getByText(title), title);
  }
  assert.equal(screen.queryByText("Upload"), null);
});

test("closing the menu reports close without creating", () => {
  renderMenu();
  fireEvent.keyDown(window.document.body, { key: "Escape" });
  assert.deepEqual(calls, ["close"]);
});
