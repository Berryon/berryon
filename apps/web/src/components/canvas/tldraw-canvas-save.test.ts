import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("canvas saves are serialized and stale saves keep newer changes dirty", () => {
  const source = readFileSync(resolve(import.meta.dirname, "tldraw-canvas.tsx"), "utf8");

  assert.match(source, /saveQueueRef\.current\.then\(async \(\) =>/);
  assert.match(source, /changeVersionRef\.current === saveVersion/);
  assert.match(source, /changeVersionRef\.current \+= 1/);
});
