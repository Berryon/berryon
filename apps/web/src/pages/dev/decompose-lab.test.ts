import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { matchRoutes } from "react-router";
import { appRoutes } from "../../lib/app-route-config";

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
  assert.equal(
    matchRoutes(appRoutes(true), "/dev/decompose-lab")?.at(-1)?.route.id,
    "decomposeLab",
  );
  assert.equal(matchRoutes(appRoutes(), "/dev/decompose-lab")?.at(-1)?.route.id, "notFound");
  assert.match(source, /const routes = appRoutes\(areDevLabsEnabled\)/);
  assert.match(source, /import\.meta\.env\.DEV \|\| import\.meta\.env\.MODE === "test"/);
});
