import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { render, cleanup, fireEvent } = await import("@testing-library/react");
const { EditorContext, createShapeId, AssetRecordType } = await import("tldraw");
const { createInstance } = await import("i18next");
const { initReactI18next } = await import("react-i18next");
await createInstance().use(initReactI18next).init({ lng: "en", resources: {} });
const { CanvasMediaProvider, useCanvasMediaPreview } = await import("./canvas-media-preview");
const { CanvasMediaSurface } = await import("./canvas-media-surface");
const { useCanvasMediaGestures } = await import("./use-canvas-media-gestures");
afterEach(cleanup);
after(() => dom.restore());

function fixture() {
  const shape = {
    id: createShapeId("photo"),
    type: "image",
    props: { assetId: AssetRecordType.createId("photo"), w: 400, h: 240 },
    meta: {},
  };
  let grouped = false;
  const editor = {
    getShape: () => shape,
    getContainer: () => document.body,
    getAsset: () => ({ type: "image", props: { src: "blob:photo" } }),
    getZoomLevel: () => 1,
    getSelectedShapeIds: () => [shape.id],
    getShapePageBounds: () => ({ x: 0, y: 0, w: 400, h: 240 }),
    pageToScreen: (point: unknown) => point,
    getViewportScreenBounds: () => ({ x: 0, y: 0, w: 800, h: 600 }),
    getInstanceState: () => ({ isCoarsePointer: false }),
    getOutermostSelectableShape: () => (grouped ? { id: "shape:group" } : shape),
    getEditingShapeId: () => null,
    getCroppingShapeId: () => null,
    getCurrentToolId: () => "select",
  };
  function Status() {
    useCanvasMediaGestures();
    const media = useCanvasMediaPreview();
    return React.createElement("output", null, media?.preview?.target.src ?? "closed");
  }
  const view = render(
    React.createElement(
      EditorContext.Provider,
      { value: editor as never },
      React.createElement(
        CanvasMediaProvider,
        null,
        React.createElement(
          "div",
          { className: "tl-shape", "data-shape-id": shape.id },
          React.createElement(
            CanvasMediaSurface,
            { shapeId: shape.id, kind: "image" },
            React.createElement("span", { "data-content": true }, "Photo"),
            React.createElement("button", null, "Control"),
            React.createElement("span", { "data-media-label": true }, "Title"),
          ),
        ),
        React.createElement(Status),
      ),
    ),
  );
  return {
    view,
    setGrouped: (value: boolean) => {
      grouped = value;
    },
    content: view.getByText("Photo"),
  };
}

test("ordinary unnamed media opens on mouse double-click", () => {
  const { view, content } = fixture();
  fireEvent.pointerDown(content, { pointerType: "mouse" });
  fireEvent.doubleClick(content);
  assert.equal(view.getByRole("status").textContent, "blob:photo");
});

test("pointer capture can retarget the double-click to the tldraw shape wrapper", () => {
  const { view, content } = fixture();
  fireEvent.pointerDown(content, { pointerType: "mouse" });
  fireEvent.doubleClick(document.body);
  assert.equal(view.getByRole("status").textContent, "blob:photo");
});

for (const label of ["Control", "Title"])
  test(`${label} double-click keeps its existing action`, () => {
    const { view } = fixture();
    fireEvent.doubleClick(view.getByText(label));
    assert.equal(view.getByRole("status").textContent, "closed");
  });

test("entering a group stays an editing gesture even after tldraw updates its focus", () => {
  const { view, content, setGrouped } = fixture();
  setGrouped(true);
  fireEvent.pointerDown(content, { pointerType: "mouse" });
  setGrouped(false);
  fireEvent.pointerDown(content, { pointerType: "mouse" });
  fireEvent.doubleClick(content);
  assert.equal(view.getByRole("status").textContent, "closed");
});

test("touch double-tap does not open, but the explicit button does", () => {
  const { view, content } = fixture();
  fireEvent.pointerDown(content, { pointerType: "touch" });
  fireEvent.doubleClick(content);
  assert.equal(view.getByRole("status").textContent, "closed");
  fireEvent.click(view.getByRole("button", { name: "imagePreview.open" }));
  assert.equal(view.getByRole("status").textContent, "blob:photo");
});
