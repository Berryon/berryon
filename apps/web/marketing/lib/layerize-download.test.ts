import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getLayerFileName } from "./layerize-download";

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

test("lazy-loads JSZip only when an archive is requested", () => {
  const source = readFileSync(new URL("./layerize-download.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /import JSZip from "jszip"/);
  assert.match(source, /await import\("jszip"\)/);
});
