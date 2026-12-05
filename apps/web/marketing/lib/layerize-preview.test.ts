import assert from "node:assert/strict";
import test from "node:test";
import { editableVectorLayerSchema } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LayerizePreview } from "../components/marketing/LayerizePreview";
import { getPreviewBounds, movePreviewLayer, movePreviewLayerGeometry } from "./layerize-preview";

test("preview movement keeps normalized geometry and leaves dragged layers reachable", () => {
  const bounds = { x: 0.25, y: 0.2, w: 0.4, h: 0.3 };
  assert.deepEqual(movePreviewLayer(bounds, 0.125, 0.25), { x: 0.375, y: 0.45 });
  assert.deepEqual(movePreviewLayer(bounds, 100, 100), { x: 0.95, y: 0.95 });
  const moved = movePreviewLayer(bounds, -100, -100);
  assert.ok(Math.abs(moved.x + bounds.w - 0.05) < 1e-9);
  assert.ok(Math.abs(moved.y + bounds.h - 0.05) < 1e-9);
  assert.deepEqual(bounds, { x: 0.25, y: 0.2, w: 0.4, h: 0.3 });
});

test("prefers pixel layout bounds and preserves pixel geometry while moving", () => {
  const layer = {
    index: 2,
    type: "subject" as const,
    url: "layer.png",
    hidden: false,
    mediaId: "media",
    zOrder: 2,
    canvasSize: { width: 640, height: 800 },
    layoutBounds: { x: -64, y: 80, width: 320, height: 400 },
    bbox: { x: 0, y: 0, w: 1, h: 1 },
  };
  assert.deepEqual(getPreviewBounds(layer), { x: -0.1, y: 0.1, w: 0.5, h: 0.5 });
  assert.deepEqual(movePreviewLayerGeometry(layer, 0.1, 0.1), {
    layoutBounds: { x: 0, y: 160, width: 320, height: 400 },
  });
});

test("preview vectors and images scale each CSS corner relative to the source canvas", () => {
  const base = {
    width: 100,
    height: 60,
    type: "subject" as const,
    hidden: false,
    canvasSize: { width: 1000, height: 500 },
    url: "/preview.png",
    mediaId: "media",
  };
  const style = editableVectorLayerSchema.parse({
    kind: "vector",
    borderRadius: 15,
    borderRadiusCorners: [10, 20, 0, 40],
  });
  const html = renderToStaticMarkup(
    createElement(LayerizePreview, {
      locale: "en",
      hasEdits: false,
      onReset() {},
      onLayerChange() {},
      layers: [
        { ...base, index: 0, zOrder: 0, editable: style },
        { ...base, index: 1, zOrder: 1, imageStyle: style },
      ],
    }),
  );
  assert.equal(html.match(/border-radius:1cqw 2cqw 0cqw 4cqw/g)?.length, 2);
});
