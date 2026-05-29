import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

function readCanvasSource(path: string) {
  return readFileSync(resolve(import.meta.dirname, path), "utf8");
}

test("canvas keeps native text but removes typography shape entry points", () => {
  const railSource = readCanvasSource("canvas-rail-toolbar.tsx");

  assert.match(railSource, /editor\.setCurrentTool\("text"\)/);
  assert.doesNotMatch(railSource, /createTypographyShapeAtViewportCenter/);
  assert.doesNotMatch(railSource, /rail\.copy\.typography/);
  assert.doesNotMatch(railSource, /rail\.shapeTools\.typography/);
});

test("canvas no longer registers typography shape, toolbar, or add-title shortcut", () => {
  const tldrawSource = readCanvasSource("tldraw-canvas.tsx");
  const floatingToolbarSource = readCanvasSource("floating-toolbar.tsx");
  const enCanvasSource = readCanvasSource("../../locales/en/canvas.ts");
  const zhCanvasSource = readCanvasSource("../../locales/zh-CN/canvas.ts");

  assert.doesNotMatch(tldrawSource, /TypographyShapeUtil/);
  assert.doesNotMatch(tldrawSource, /TypographyToolbar/);
  assert.doesNotMatch(floatingToolbarSource, /createMediaTitleTypographyShape/);
  assert.doesNotMatch(floatingToolbarSource, /floatingToolbar\.addTitle/);
  assert.doesNotMatch(enCanvasSource, /canvas-typography/);
  assert.doesNotMatch(zhCanvasSource, /canvas-typography/);
});
