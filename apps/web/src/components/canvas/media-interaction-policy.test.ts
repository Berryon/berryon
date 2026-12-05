import assert from "node:assert/strict";
import test from "node:test";
import {
  canOpenMediaPreview,
  getMediaControlsLayout,
  usesNativeImageEditing,
} from "./media-interaction-policy";

test("media controls keep actionable screen targets at different canvas zoom levels", () => {
  for (const [zoom, expected] of [
    [0.25, "compact"],
    [0.5, "compact"],
    [1, "full"],
    [2, "full"],
  ] as const) {
    assert.equal(
      getMediaControlsLayout({
        visibleWidth: 400 * zoom,
        visibleHeight: 240 * zoom,
        coarsePointer: false,
      }),
      expected,
    );
  }
  assert.equal(
    getMediaControlsLayout({ visibleWidth: 79, visibleHeight: 80, coarsePointer: false }),
    "toolbar",
  );
  assert.equal(
    getMediaControlsLayout({ visibleWidth: 100, visibleHeight: 80, coarsePointer: true }),
    "toolbar",
  );
  assert.equal(
    getMediaControlsLayout({ visibleWidth: 500, visibleHeight: 30, coarsePointer: false }),
    "toolbar",
  );
});
test("double-click preview yields to controls, touch, group entry, editing and unavailable media", () => {
  const normal = {
    pointerType: "mouse",
    interactiveTarget: false,
    editing: false,
    enteringGroup: false,
    ready: true,
  };
  assert.equal(canOpenMediaPreview(normal), true);
  for (const override of [
    { pointerType: "touch" },
    { interactiveTarget: true },
    { editing: true },
    { enteringGroup: true },
    { ready: false },
  ]) {
    assert.equal(canOpenMediaPreview({ ...normal, ...override }), false);
  }
});
test("decomposed and styled layers retain native image editing while ordinary images use preview", () => {
  assert.equal(usesNativeImageEditing({ source: "decomposed-layer" }), true);
  assert.equal(usesNativeImageEditing({ imageStyle: { borderRadius: 0 } }), true);
  assert.equal(usesNativeImageEditing({ source: "uploaded", name: "Photo" }), false);
  assert.equal(usesNativeImageEditing({}), false);
});
