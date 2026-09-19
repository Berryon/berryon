import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildLayerArchiveManifest,
  getEffectiveLayerTextAlign,
  getLayerFileName,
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
