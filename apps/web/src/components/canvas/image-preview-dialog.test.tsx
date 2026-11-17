import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { render, cleanup, fireEvent } = await import("@testing-library/react");
const { EditorContext } = await import("tldraw");
const { createInstance } = await import("i18next");
const { initReactI18next } = await import("react-i18next");
await createInstance().use(initReactI18next).init({ lng: "en", resources: {} });
const { ImagePreviewDialog } = await import("./image-preview-dialog");
afterEach(async () => {
  cleanup();
  await new Promise((resolve) => setTimeout(resolve, 0));
});
after(() => dom.restore());

test("image preview keeps zoom controls and toggles fit/actual size on double-click", () => {
  const editor = {
    menus: { addOpenMenu() {}, deleteOpenMenu() {} },
    getContainer: () => document.body,
  };
  const view = render(
    React.createElement(
      EditorContext.Provider,
      { value: editor as never },
      React.createElement(ImagePreviewDialog, { src: "blob:image", alt: "Photo", onClose() {} }),
    ),
  );
  assert.ok(
    document.querySelector('button[aria-label="mediaPreview.back"]'),
    "shared return button exists",
  );
  const viewport = view.getByRole("region", { name: "imagePreview.open" });
  Object.defineProperties(viewport, { clientWidth: { value: 800 }, clientHeight: { value: 600 } });
  const image = document.querySelector("img") as HTMLImageElement;
  Object.defineProperties(image, { naturalWidth: { value: 1600 }, naturalHeight: { value: 1200 } });
  fireEvent.load(image);
  assert.ok(view.getByText("50%"));
  fireEvent.doubleClick(viewport);
  assert.ok(view.getByText("100%"));
  fireEvent.doubleClick(viewport);
  assert.ok(view.getByText("50%"));
  fireEvent.click(view.getByRole("button", { name: "imagePreview.zoomIn" }));
  assert.ok(view.getByText("63%"));
  fireEvent.click(view.getByRole("button", { name: "imagePreview.fit" }));
  assert.ok(view.getByText("50%"));
});
