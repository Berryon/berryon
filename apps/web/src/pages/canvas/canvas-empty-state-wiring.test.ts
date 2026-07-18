import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const canvasPageSource = readFileSync(resolve(import.meta.dirname, "index.tsx"), "utf8");
const tldrawCanvasSource = readFileSync(
  resolve(import.meta.dirname, "../../components/canvas/tldraw-canvas.tsx"),
  "utf8",
);

test("CanvasPage remounts TldrawCanvas when the project id changes", () => {
  assert.match(canvasPageSource, /<TldrawCanvas\s+key=\{project\.id\}/);
});

test("an unresolved import intent suppresses the empty state before media resolves", () => {
  assert.match(canvasPageSource, /initialImportPending=\{Boolean\(importMediaId\)\}/);
  assert.match(tldrawCanvasSource, /initialImportPending\?: boolean;/);
  assert.match(tldrawCanvasSource, /Boolean\(initialImportPending\)/);
});
