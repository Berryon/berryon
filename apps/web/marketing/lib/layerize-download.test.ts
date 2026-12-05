import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { editableVectorLayerSchema, roundedRectPath } from "@repo/shared";
import {
  buildLayerArchiveManifest,
  getEffectiveLayerTextAlign,
  getLayerFileName,
  renderLayerPng,
} from "./layerize-download";

test("builds stable PNG names for separated layers", () => {
  assert.equal(
    getLayerFileName({
      index: 0,
      name: "Reconstructed Background",
      type: "background",
    }),
    "01-reconstructed-background.png",
  );
  assert.equal(
    getLayerFileName({
      index: 3,
      name: "Bottle / Label ✨",
      type: "subject",
    }),
    "04-bottle-label.png",
  );
});

test("keeps left-aligned provider text inside centered and end-aligned layer boxes", () => {
  assert.equal(getEffectiveLayerTextAlign({ alignX: "center", textAlign: "left" }), "center");
  assert.equal(getEffectiveLayerTextAlign({ alignX: "flex-end", textAlign: "left" }), "right");
  assert.equal(getEffectiveLayerTextAlign({ alignX: "flex-start", textAlign: "left" }), "left");
});

test("keeps editable metadata and the selected model in the archive manifest", () => {
  const manifest = buildLayerArchiveManifest(
    [
      {
        editable: {
          kind: "vector",
          color: "#ff0000",
          borderRadius: 12,
          borderRadiusCorners: [15, 15, 0, 0],
          borderWidth: 2,
          borderColor: "#00ff00",
        },
        hidden: true,
        index: 0,
        layoutBounds: { x: -10, y: 4, width: 100, height: 80 },
        type: "subject",
        url: "https://cdn.example/layer.png",
      },
    ],
    "Bria RMBG 2.0 Ad De-layer",
  );
  assert.equal(manifest.model, "Bria RMBG 2.0 Ad De-layer");
  assert.equal(manifest.version, 1);
  assert.deepEqual(manifest.layers[0]?.editable, {
    kind: "vector",
    color: "#ff0000",
    borderRadius: 12,
    borderRadiusCorners: [15, 15, 0, 0],
    borderWidth: 2,
    borderColor: "#00ff00",
  });
  assert.equal(manifest.layers[0]?.hidden, true);
  assert.equal("url" in (manifest.layers[0] ?? {}), false);
});

test("lazy-loads JSZip only when an archive is requested", () => {
  const source = readFileSync(new URL("./layerize-download.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /import JSZip from "jszip"/);
  assert.match(source, /await import\("jszip"\)/);
  assert.match(source, /fetch\(marketingAssetUrl\(layer\.url\)\)/);
});

test("PNG downloads clip the bitmap and draw the inset border using the layer corners", async (t) => {
  const draws: Array<[string, string?]> = [];
  const context = {
    fill: (path: { d: string }) => draws.push(["fill", path.d]),
    stroke: (path: { d: string }) => draws.push(["stroke", path.d]),
    clip: (path: { d: string }) => draws.push(["clip", path.d]),
    drawImage: () => draws.push(["image"]),
    save() {},
    restore() {},
  };
  const globals = {
    document: {
      createElement: () => ({
        getContext: () => context,
        toBlob: (done: (blob: Blob) => void) => done(new Blob()),
      }),
    },
    Path2D: class {
      constructor(readonly d: string) {}
    },
    createImageBitmap: async () => ({ width: 80, height: 40, close() {} }),
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  t.mock.method(globalThis, "fetch", async () => new Response(new Blob()));
  const layer = { width: 80, height: 40, index: 0, type: "subject" as const, url: "/layer.png" };
  const editable = editableVectorLayerSchema.parse({
    kind: "vector",
    borderRadius: 3,
    borderWidth: 2,
  });
  await renderLayerPng({ ...layer, editable });
  assert.deepEqual(draws.splice(0), [
    ["fill", roundedRectPath(80, 40, [3, 3, 3, 3])],
    ["stroke", roundedRectPath(80, 40, [3, 3, 3, 3], 1)],
  ]);
  const imageStyle = {
    ...editable,
    borderRadiusCorners: [15, 15, 0, 0] as [number, number, number, number],
  };
  await renderLayerPng({ ...layer, imageStyle });
  const outline = roundedRectPath(80, 40, imageStyle.borderRadiusCorners);
  const stroke = roundedRectPath(80, 40, imageStyle.borderRadiusCorners, 1);
  assert.deepEqual(draws, [
    ["fill", outline],
    ["stroke", stroke],
    ["clip", outline],
    ["image"],
    ["stroke", stroke],
  ]);
});
