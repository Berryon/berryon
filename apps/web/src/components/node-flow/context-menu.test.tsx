import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { getCreateMenuPosition } from "./create-menu-position";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { NodeFlowContextMenu } = await import("./context-menu");
await i18n.init({ lng: "en", resources: {} });

afterEach(cleanup);
after(() => dom.restore());

function setup(nodeId?: string, canDelete = true, onAction?: (action: string) => void) {
  const actions: string[] = [];
  const view = render(
    <I18nextProvider i18n={i18n}>
      <NodeFlowContextMenu
        point={{ x: 300, y: 450 }}
        nodeId={nodeId}
        canDelete={canDelete}
        canUndo
        canRedo
        canPaste
        onAction={(action) => {
          actions.push(action);
          onAction?.(action);
        }}
        onClose={() => actions.push("close")}
      />
    </I18nextProvider>,
  );
  return { actions, ...view };
}

test("node shortcuts share menu actions with pointer activation after canvas focus returns", () => {
  const { actions, container } = setup("B");
  fireEvent.keyDown(document.body, { key: "Backspace" });
  fireEvent.keyDown(document.body, { key: "Delete" });
  fireEvent.keyDown(document.body, { key: "c", metaKey: true });
  fireEvent.keyDown(document.body, { key: "d", ctrlKey: true });
  assert.deepEqual(actions, [
    "delete",
    "close",
    "delete",
    "close",
    "copy",
    "close",
    "duplicate",
    "close",
  ]);
  fireEvent.click(container.querySelector('[data-context-action="delete"]')!);
  assert.equal(actions[8], "delete");
});

test("Cmd/Ctrl+V only closes the menu and leaves the key to the native paste event", () => {
  const own = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  let reads = 0;
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      readText: async () => {
        reads++;
        return "";
      },
    },
  });
  try {
    // Mirrors the canvas overlays: the menu's Paste action reads the async clipboard API.
    const { actions, container } = setup("B", true, (action) => {
      if (action === "paste") void navigator.clipboard.readText();
    });
    // `true`: not default-prevented, so the browser still dispatches its `paste` event.
    assert.equal(fireEvent.keyDown(document.body, { key: "v", metaKey: true }), true);
    assert.equal(fireEvent.keyDown(document.body, { key: "V", ctrlKey: true }), true);
    assert.equal(fireEvent.keyDown(document.body, { key: "v", metaKey: true, repeat: true }), true);
    assert.deepEqual(actions, ["close", "close"]);
    assert.equal(reads, 0);
    // Choosing the Paste row itself still uses the async clipboard API.
    fireEvent.click(container.querySelector('[data-context-action="paste"]')!);
    assert.deepEqual(actions.slice(0, 3), ["close", "close", "paste"]);
    assert.equal(reads, 1);
  } finally {
    if (own) Object.defineProperty(navigator, "clipboard", own);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});

test("locked deletes, IME keys, editable fields and other overlays never dispatch commands", () => {
  const { actions, container } = setup("B", false);
  fireEvent.keyDown(document.body, { key: "Delete" });
  fireEvent.click(container.querySelector('[data-context-action="delete"]')!);
  fireEvent.keyDown(document.body, { key: "c", ctrlKey: true, keyCode: 229 });
  fireEvent.keyDown(document.body, { key: "d", ctrlKey: true, repeat: true });
  for (const role of ["textbox", "menu", "dialog", "alertdialog", "listbox"]) {
    const target = document.createElement("div");
    target.setAttribute("role", role);
    container.append(target);
    fireEvent.keyDown(target, { key: "d", metaKey: true });
  }
  assert.deepEqual(actions, []);
});

test("pane shortcuts use history commands and never delete the prior selection", () => {
  const { actions } = setup();
  fireEvent.keyDown(document.body, { key: "Delete" });
  fireEvent.keyDown(document.body, { key: "z", metaKey: true });
  fireEvent.keyDown(document.body, { key: "Z", shiftKey: true, ctrlKey: true });
  assert.deepEqual(actions, ["undo", "close", "redo", "close"]);
});

test("reported 569px menu and small resized windows keep both edges reachable", () => {
  const menu = { offsetWidth: 240, offsetHeight: 569 };
  for (const viewport of [
    { width: 1470, height: 1033 },
    { width: 350, height: 420 },
  ]) {
    for (const x of [0, viewport.width / 2, viewport.width]) {
      for (const y of [0, 450, viewport.height]) {
        const pos = getCreateMenuPosition({ x, y }, menu, viewport);
        assert.ok(pos.x >= 12 && pos.x + menu.offsetWidth <= viewport.width - 12);
        const height = Math.min(viewport.height - 24, menu.offsetHeight);
        assert.ok(pos.y >= 12 && pos.y + height <= viewport.height - 12);
      }
    }
  }
});
