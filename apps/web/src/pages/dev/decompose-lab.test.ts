import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("Decompose Lab exposes speed budgets and optional LayerD comparison", () => {
  const source = readFileSync(resolve(import.meta.dirname, "decompose-lab.tsx"), "utf8");
  const types = readFileSync(resolve(import.meta.dirname, "decompose-lab-types.ts"), "utf8");

  assert.match(types, /qwen-layered/);
  assert.match(types, /layerd/);
  assert.match(types, /PROCESSING_MODES/);
  assert.match(types, /LAYER_OPTIONS/);
  assert.match(source, /api\.api\.dev\["decompose-lab"\]\.samples\.\$get/);
  assert.match(source, /api\.api\.dev\["decompose-lab"\]\.run\.\$post/);
  assert.match(source, /numLayers/);
  assert.match(source, /runAllSamples/);
  assert.match(source, /processingMode/);
  assert.match(source, /compareLayerD/);
});

test("App mounts Decompose Lab only behind dev or test mode", () => {
  const source = readFileSync(resolve(import.meta.dirname, "../../App.tsx"), "utf8");

  assert.match(source, /DecomposeLabPage/);
  assert.match(source, /\/dev\/decompose-lab/);
  assert.match(source, /import\.meta\.env\.DEV \|\| import\.meta\.env\.MODE === "test"/);
});
