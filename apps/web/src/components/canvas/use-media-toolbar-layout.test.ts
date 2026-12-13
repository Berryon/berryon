import assert from "node:assert/strict";
import test, { after } from "node:test";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
after(() => dom.restore());
const { renderHook, act } = await import("@testing-library/react");
const { useMediaToolbarLayout } = await import("./use-media-toolbar-layout");

test("media toolbar tracks selected image geometry and clears when selection becomes SVG", () => {
  const image = {
    id: "shape:image",
    type: "image",
    meta: { source: "uploaded" },
    props: { assetId: "asset:one" },
  };
  let selection: { type: string }[] = [image];
  let change = () => {};
  let disposed = false;
  const editor = {
    getSelectedShapes: () => selection,
    getShape: () => image,
    getAsset: () => ({ props: { src: "local.png" } }),
    getZoomLevel: () => 1,
    getViewportScreenBounds: () => ({ x: 0, y: 0, w: 1440, h: 800 }),
    getShapePageBounds: () => ({ x: 300, y: 200, w: 200, h: 100 }),
    pageToScreen: (p: unknown) => p,
    store: {
      listen: (update: () => void) => {
        change = update;
        return () => {
          disposed = true;
        };
      },
    },
  } as unknown as Editor;
  const { result, unmount } = renderHook(() => useMediaToolbarLayout(editor));
  assert.equal(result.current.selectedImageId, image.id);
  assert.equal(result.current.getSelectedAssetUrl(), "local.png");
  assert.deepEqual(result.current.toolbarPosition, { x: 400, y: 140 });
  selection = [{ type: "svg" }];
  act(() => change());
  assert.equal(result.current.toolbarPosition, null);
  assert.equal(result.current.getSelectedShape(), null);
  unmount();
  assert.equal(disposed, true);
});
