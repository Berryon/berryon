import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { NodeFlowImageEditSource } from "@/lib/node-flow-image-edit-types";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowImageMoreMenu } = await import("./image-more-menu");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const SOURCE: NodeFlowImageEditSource = {
  nodeId: "node-1",
  url: "https://example.com/source.png",
  width: 1200,
  height: 900,
  title: "Source image",
};

function renderMenu(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowImageMoreMenu, {
        source: SOURCE,
        disabled: false,
        onSplit: () => {},
        ...overrides,
      } as never),
    ),
  );
}

function trigger(): HTMLButtonElement {
  return screen.getByRole("button", { name: nodeFlowEn.imageTools.moreTitle }) as HTMLButtonElement;
}

function option(grid: number): HTMLButtonElement {
  const element = window.document.querySelector(`[data-image-split="${grid}"]`);
  assert.ok(element);
  return element as HTMLButtonElement;
}

function gridLabel(grid: number) {
  return nodeFlowEn.imageTools.splitGrid.replaceAll("{{size}}", String(grid));
}

beforeEach(() => cleanup());
afterEach(() => cleanup());
after(() => dom.restore());

test("the trigger opens the quick-split menu with three grid options", () => {
  renderMenu();
  assert.equal(trigger().getAttribute("data-image-more-trigger"), "true");
  assert.equal(screen.queryByRole("dialog"), null);
  fireEvent.click(trigger());
  assert.ok(screen.getByRole("dialog", { name: nodeFlowEn.imageTools.moreTitle }));
  assert.equal(
    screen.getByText(nodeFlowEn.imageTools.quickSplit).textContent,
    nodeFlowEn.imageTools.quickSplit,
  );
  for (const grid of [2, 3, 4] as const) {
    const item = option(grid);
    assert.equal(item.getAttribute("data-image-split"), String(grid));
    assert.equal(item.textContent, gridLabel(grid));
    assert.equal(item.disabled, false);
  }
});

test("each grid option reports its size and closes the menu", async () => {
  for (const grid of [2, 3, 4] as const) {
    const calls: number[] = [];
    renderMenu({
      onSplit: (value: number) => {
        calls.push(value);
      },
    });
    fireEvent.click(trigger());
    await act(async () => {
      fireEvent.click(option(grid));
    });
    assert.deepEqual(calls, [grid]);
    assert.equal(screen.queryByRole("dialog"), null);
    cleanup();
  }
});

test("a disabled menu cannot be opened", () => {
  renderMenu({ disabled: true });
  assert.equal(trigger().disabled, true);
  fireEvent.click(trigger());
  assert.equal(screen.queryByRole("dialog"), null);
});

test("a source-less image cannot open the split menu", () => {
  renderMenu({ source: null });
  assert.equal(trigger().disabled, true);
  fireEvent.click(trigger());
  assert.equal(screen.queryByRole("dialog"), null);
});

test("splitting disables the options, shows progress and closes when done", async () => {
  let finish: (() => void) | undefined;
  const calls: number[] = [];
  renderMenu({
    onSplit: (grid: number) => {
      calls.push(grid);
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    },
  });
  fireEvent.click(trigger());
  fireEvent.click(option(3));
  assert.deepEqual(calls, [3]);
  assert.equal(option(3).disabled, true);
  assert.equal(trigger().disabled, true);
  assert.equal(screen.getByRole("status").textContent, nodeFlowEn.imageTools.splitting);
  assert.ok(screen.getByRole("dialog"));
  await act(async () => {
    finish?.();
    await Promise.resolve();
  });
  assert.equal(screen.queryByRole("dialog"), null);
  assert.equal(trigger().disabled, false);
});
