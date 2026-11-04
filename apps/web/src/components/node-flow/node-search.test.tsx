import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { NodeFlowNode } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowSearch } = await import("./node-search");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

function nodes(): NodeFlowNode[] {
  return [
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "img", title: "产品图" }),
    createNodeFlowNode("video", { x: 0, y: 200 }, { id: "vid", title: "产品视频" }),
    createNodeFlowNode("text", { x: 0, y: 400 }, { id: "txt", title: "旁白", text: "copy" }),
  ];
}

const calls: string[] = [];
const baseProps = {
  open: true,
  nodes: nodes(),
  onOpenChange: (open: boolean) => calls.push(`open:${open}`),
  onLocate: (nodeId: string) => calls.push(`locate:${nodeId}`),
};

function renderSearch(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowSearch, { ...baseProps, ...overrides } as never),
    ),
  );
}

function input() {
  return window.document.querySelector('[role="combobox"]') as HTMLInputElement;
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("closed search renders nothing", () => {
  const { container } = renderSearch({ open: false });
  assert.equal(container.innerHTML, "");
});

test("open search focuses the combobox and lists all node types", () => {
  renderSearch();
  const field = input();
  assert.ok(field);
  assert.equal(window.document.activeElement, field);
  const chips = window.document.querySelectorAll(".nf-node-search-chip");
  assert.equal(chips.length, 5);
  assert.equal(chips[0]?.getAttribute("aria-pressed"), "true");
  assert.equal(window.document.querySelectorAll('[role="option"]').length, 3);
});

test("typing filters rows, updates the count and activedescendant", () => {
  renderSearch();
  const field = input();
  fireEvent.change(field, { target: { value: "产品" } });
  const options = window.document.querySelectorAll('[role="option"]');
  assert.equal(options.length, 2);
  assert.equal(field.getAttribute("aria-activedescendant"), options[0]?.id);
  const count = window.document.querySelector(".nf-node-search-footer [aria-live]");
  assert.match(count?.textContent ?? "", /2/);
});

test("type chips toggle the filter and clear restores every row", () => {
  renderSearch();
  const chips = window.document.querySelectorAll(".nf-node-search-chip");
  const videoChip = chips[2] as HTMLElement;
  fireEvent.click(videoChip);
  assert.equal(videoChip.getAttribute("aria-pressed"), "true");
  assert.equal(window.document.querySelectorAll('[role="option"]').length, 1);
  fireEvent.click(chips[0] as HTMLElement);
  assert.equal(window.document.querySelectorAll('[role="option"]').length, 3);
});

test("arrow keys move the active row and enter locates it", () => {
  renderSearch();
  const field = input();
  fireEvent.keyDown(field, { key: "ArrowDown" });
  const options = () => window.document.querySelectorAll('[role="option"]');
  assert.equal(field.getAttribute("aria-activedescendant"), options()[1]?.id);
  fireEvent.keyDown(field, { key: "ArrowUp" });
  assert.equal(field.getAttribute("aria-activedescendant"), options()[0]?.id);
  fireEvent.keyDown(field, { key: "Enter" });
  assert.deepEqual(calls, ["locate:img", "open:false"]);
});

test("clicking a row locates its node", () => {
  renderSearch();
  const first = window.document.querySelector('[role="option"]') as Element;
  first.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true }));
  first.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  assert.deepEqual(calls, ["locate:img", "open:false"]);
});

test("layered escape clears the query, then filters, then closes", () => {
  renderSearch();
  const field = input();
  fireEvent.change(field, { target: { value: "产品" } });
  fireEvent.click(window.document.querySelectorAll(".nf-node-search-chip")[2] as HTMLElement);
  fireEvent.keyDown(field, { key: "Escape" });
  assert.equal(input().value, "");
  assert.equal(
    window.document.querySelectorAll(".nf-node-search-chip")[2]?.getAttribute("aria-pressed"),
    "true",
  );
  fireEvent.keyDown(input(), { key: "Escape" });
  assert.equal(
    window.document.querySelectorAll(".nf-node-search-chip")[2]?.getAttribute("aria-pressed"),
    "false",
  );
  fireEvent.keyDown(input(), { key: "Escape" });
  assert.equal(calls.filter((call) => call === "open:false").length, 1);
});

test("hovering a row moves aria-selected", () => {
  renderSearch();
  const options = window.document.querySelectorAll('[role="option"]');
  fireEvent.pointerMove(options[2] as Element);
  const selected = [...window.document.querySelectorAll('[role="option"]')].filter(
    (option) => option.getAttribute("aria-selected") === "true",
  );
  assert.equal(selected.length, 1);
  assert.equal(selected[0]?.id, options[2]?.id);
});
