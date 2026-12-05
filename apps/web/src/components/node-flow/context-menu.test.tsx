import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowContextMenu } = await import("./context-menu");
type ContextMenuProps = React.ComponentProps<typeof NodeFlowContextMenu>;

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: string[] = [];
const baseProps = {
  point: { x: 80, y: 60 },
  onAction: (action: ContextMenuProps["onAction"] extends (a: infer A) => void ? A : never) =>
    calls.push(`action:${action}`),
  onClose: () => calls.push("close"),
};

function menuElement(overrides: Partial<ContextMenuProps> = {}) {
  return React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(NodeFlowContextMenu, { ...baseProps, ...overrides } as ContextMenuProps),
  );
}

function renderMenu(overrides: Partial<ContextMenuProps> = {}) {
  return render(menuElement(overrides));
}

function row(action: string) {
  return window.document.querySelector(`[data-context-action="${action}"]`);
}

function activate(element: Element) {
  element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("image node menu follows the availability matrix", () => {
  renderMenu({
    nodeId: "node-1",
    nodeType: "image",
    hasMedia: true,
    canSave: true,
    canCopyMedia: true,
  });
  for (const action of ["save", "download", "copy", "copyMedia", "duplicate", "delete"]) {
    assert.equal(row(action)?.getAttribute("aria-disabled"), "false", action);
  }
  for (const action of ["group", "ungroup"]) {
    assert.equal(row(action)?.getAttribute("aria-disabled"), "true", action);
  }
  // Unimplemented rows are not rendered at all.
  for (const action of ["applyHistory", "feedback", "tools"]) {
    assert.equal(row(action), null, action);
  }
  assert.equal(row("paste")?.getAttribute("aria-disabled"), "true");
  assert.ok(row("pin-yellow"));
  assert.ok(row("pin-clear"));
});

test("enabled rows dispatch the action, disabled rows stay inert", () => {
  renderMenu({
    nodeId: "node-1",
    nodeType: "image",
    hasMedia: true,
    canSave: true,
    canCopyMedia: true,
  });
  const copy = row("copy");
  assert.ok(copy);
  activate(copy);
  assert.equal(calls[0], "action:copy");
  assert.ok(calls.includes("close"));
  calls.length = 0;
  const disabledGroup = row("group");
  assert.ok(disabledGroup);
  activate(disabledGroup);
  assert.equal(calls.length, 0);
});

test("audio and text menus drop media rows and disable save", () => {
  for (const type of ["audio", "text"] as const) {
    cleanup();
    calls.length = 0;
    renderMenu({ nodeId: `${type}-1`, nodeType: type });
    assert.equal(row("save")?.getAttribute("aria-disabled"), "true");
    assert.equal(row("download"), null);
    assert.equal(row("copyMedia"), null);
    assert.equal(row("copy")?.getAttribute("aria-disabled"), "false");
    assert.equal(row("delete")?.getAttribute("aria-disabled"), "false");
  }
});

test("pane menu disables paste and undo/redo without history", () => {
  renderMenu({ canPaste: false, canUndo: false, canRedo: false });
  for (const action of ["upload", "assets", "add"]) {
    assert.equal(row(action)?.getAttribute("aria-disabled"), "false", action);
  }
  for (const action of ["paste", "undo", "redo"]) {
    assert.equal(row(action)?.getAttribute("aria-disabled"), "true", action);
  }
  assert.equal(row("tools"), null);
});

test("keyboard enter runs the highlighted available action", () => {
  renderMenu({
    nodeId: "node-1",
    nodeType: "image",
    hasMedia: true,
    canSave: true,
    canCopyMedia: true,
  });
  window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  assert.equal(calls[0], "action:save");
  assert.ok(calls.includes("close"));
});

test("escape closes without dispatching an action", () => {
  renderMenu({
    nodeId: "node-1",
    nodeType: "image",
    hasMedia: true,
    canSave: true,
    canCopyMedia: true,
  });
  window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.deepEqual(calls, ["close"]);
});

function activePinRows() {
  return [
    ...window.document.querySelectorAll('[data-context-action^="pin-"][data-pin-active="true"]'),
  ];
}

test("the persisted pin color row is marked active with one trailing check", () => {
  renderMenu({
    nodeId: "node-1",
    nodeType: "image",
    hasMedia: true,
    canSave: true,
    canCopyMedia: true,
    nodePin: { color: "blue" },
  });
  const active = activePinRows();
  assert.equal(active.length, 1);
  assert.equal(active[0]?.getAttribute("data-context-action"), "pin-blue");
  assert.equal(active[0]?.getAttribute("aria-current"), "true");
  for (const color of ["yellow", "green", "pink", "purple", "orange"]) {
    assert.equal(row(`pin-${color}`)?.getAttribute("data-pin-active"), null, color);
    assert.equal(row(`pin-${color}`)?.getAttribute("aria-current"), null, color);
  }
  // The clear row is an action, not a state, so it never reads as the active color.
  assert.equal(row("pin-clear")?.getAttribute("data-pin-active"), null);
  const checks = [...window.document.querySelectorAll(".nf-menu-pin-check")];
  assert.equal(checks.length, 1);
  assert.equal(checks[0]?.textContent, "✓");
  assert.equal(checks[0]?.parentElement?.getAttribute("data-context-action"), "pin-blue");
  const blue = row("pin-blue");
  assert.ok(blue);
  activate(blue);
  assert.equal(calls[0], "action:pin-blue");
  assert.ok(calls.includes("close"));
});

test("an unpinned node has no active pin row and no check glyph", () => {
  renderMenu({
    nodeId: "node-1",
    nodeType: "image",
    hasMedia: true,
    canSave: true,
    canCopyMedia: true,
    nodePin: null,
  });
  assert.deepEqual(activePinRows(), []);
  assert.equal(window.document.querySelectorAll(".nf-menu-pin-check").length, 0);
  assert.ok(row("pin-clear"));
});

test("the active pin row follows the pinned color on re-render while clear still fires", () => {
  const view = renderMenu({
    nodeId: "node-1",
    nodeType: "image",
    hasMedia: true,
    canSave: true,
    canCopyMedia: true,
    nodePin: { color: "blue" },
  });
  assert.equal(row("pin-blue")?.getAttribute("data-pin-active"), "true");
  view.rerender(
    menuElement({
      nodeId: "node-1",
      nodeType: "image",
      hasMedia: true,
      canSave: true,
      canCopyMedia: true,
      nodePin: { color: "yellow" },
    }),
  );
  assert.equal(row("pin-yellow")?.getAttribute("data-pin-active"), "true");
  assert.equal(row("pin-blue")?.getAttribute("data-pin-active"), null);
  const checks = [...window.document.querySelectorAll(".nf-menu-pin-check")];
  assert.equal(checks.length, 1);
  assert.equal(checks[0]?.parentElement?.getAttribute("data-context-action"), "pin-yellow");
  calls.length = 0;
  const clear = row("pin-clear");
  assert.ok(clear);
  activate(clear);
  assert.equal(calls[0], "action:pin-clear");
  assert.ok(calls.includes("close"));
});
