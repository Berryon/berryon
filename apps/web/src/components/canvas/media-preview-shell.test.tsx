import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { render, cleanup, fireEvent } = await import("@testing-library/react");
const { MediaPreviewShell } = await import("./media-preview-shell");
const { initReactI18next } = await import("react-i18next");
const { createInstance } = await import("i18next");
await createInstance().use(initReactI18next).init({ lng: "en", resources: {} });
afterEach(cleanup);
after(() => dom.restore());

test("preview blocks canvas shortcuts while open and unregisters on close", () => {
  const menus = new Set<string>();
  const editor = {
    menus: {
      addOpenMenu: (id: string) => menus.add(id),
      deleteOpenMenu: (id: string) => menus.delete(id),
    },
    getContainer: () => document.body,
  };
  const view = render(
    React.createElement(
      MediaPreviewShell,
      { editor, label: "Clip", src: "blob:clip", onClose: () => {} },
      React.createElement("button", null, "Play"),
    ),
  );
  assert.equal(menus.size, 1);
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog);
  const wheel = new window.WheelEvent("wheel", { bubbles: true, cancelable: true, deltaX: 40 });
  dialog.dispatchEvent(wheel);
  assert.equal(wheel.defaultPrevented, true);
  view.unmount();
  assert.equal(menus.size, 0);
});

test("closing restores the opener rather than moving focus back to the canvas", async () => {
  const opener = document.createElement("button");
  const canvas = document.createElement("button");
  document.body.append(opener, canvas);
  const editor = { menus: { addOpenMenu() {}, deleteOpenMenu() {} }, getContainer: () => canvas };
  const view = render(
    React.createElement(MediaPreviewShell, {
      editor,
      label: "Clip",
      src: "blob:clip",
      onClose() {},
      returnFocusTo: opener,
    }),
  );
  view.unmount();
  await React.act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  assert.equal(document.activeElement === opener, true);
  opener.remove();
  canvas.remove();
});

test("Escape leaves native fullscreen before closing the preview", () => {
  let closed = 0;
  let exited = 0;
  const editor = {
    menus: { addOpenMenu: () => {}, deleteOpenMenu: () => {} },
    getContainer: () => document.body,
  };
  render(
    React.createElement(
      MediaPreviewShell,
      {
        editor,
        label: "Clip",
        src: "blob:clip",
        onClose: () => {
          closed++;
        },
      },
      React.createElement("div", null, "Video"),
    ),
  );
  const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
  Object.defineProperty(document, "fullscreenElement", { configurable: true, value: dialog });
  Object.defineProperty(document, "exitFullscreen", {
    configurable: true,
    value: async () => {
      exited++;
      Object.defineProperty(document, "fullscreenElement", { configurable: true, value: null });
    },
  });
  fireEvent(document, new window.Event("fullscreenchange"));
  fireEvent.keyDown(document, { key: "Escape" });
  assert.equal(exited, 1);
  assert.equal(closed, 0);
  fireEvent.keyDown(document, { key: "Escape" });
  assert.equal(closed, 1);
});
