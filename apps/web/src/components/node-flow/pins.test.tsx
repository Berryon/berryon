import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument, type NodeFlowPinColor } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { NodeFlowPins } = await import("./pins");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

function documentWithPins(pins: Record<string, NodeFlowPinColor | null>): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(
    ...Object.entries(pins).map(([id, color], index) => ({
      ...createNodeFlowNode("image", { x: index * 300, y: 0 }, { id, title: id }),
      pin: color ? { color } : null,
    })),
  );
  return document;
}

const located: string[] = [];

function renderPins(document: NodeFlowDocument) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowPins, {
        document,
        editor: { setNodePin: () => true },
        onLocate: (nodeId: string) => located.push(nodeId),
      }),
    ),
  );
}

beforeEach(() => {
  located.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("pins renders nothing when no node is pinned", () => {
  const { container } = renderPins(documentWithPins({ a: null, b: null }));
  assert.equal(container.innerHTML, "");
});

test("pins groups chips by color with count and accessible labels", () => {
  renderPins(documentWithPins({ a: "yellow", b: "yellow", c: "blue" }));
  assert.equal(screen.getByRole("toolbar").getAttribute("aria-label"), "Pin");
  const chips = screen.getAllByRole("button");
  assert.equal(chips.length, 2);
  assert.match(chips[0]?.getAttribute("aria-label") ?? "", /Yellow/);
  assert.equal(chips[0]?.querySelector(".nf-pins-count")?.textContent, "2");
  assert.equal(chips[1]?.querySelector(".nf-pins-count")?.textContent, "1");
  assert.equal(chips[0]?.querySelector(".nf-pins-dot")?.getAttribute("data-color"), "yellow");
});

test("clicking a color chip cycles through its pinned nodes and wraps", () => {
  renderPins(documentWithPins({ a: "yellow", b: "yellow", c: "blue" }));
  const chip = screen.getAllByRole("button")[0] as HTMLElement;
  fireEvent.click(chip);
  assert.deepEqual(located, ["a"]);
  fireEvent.click(chip);
  assert.deepEqual(located, ["a", "b"]);
  fireEvent.click(chip);
  assert.deepEqual(located, ["a", "b", "a"]);
});

test("each color chip navigates only its own nodes", () => {
  renderPins(documentWithPins({ a: "yellow", b: "blue" }));
  fireEvent.click(screen.getAllByRole("button")[1] as HTMLElement);
  assert.deepEqual(located, ["b"]);
});
