import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("canvas rail toolbar exposes tldraw geo shapes and line tool", () => {
  const source = readFileSync(resolve(import.meta.dirname, "canvas-rail-toolbar.tsx"), "utf8");

  assert.match(source, /GeoShapeGeoStyle/);
  assert.match(source, /selectTool\("line"\)|setCurrentTool\("line"\)/);
  assert.match(source, /shapeTools\.rectangle/);
  assert.match(source, /shapeTools\.heart/);
  assert.match(source, /group-hover:opacity-100/);
  assert.doesNotMatch(source, /min-h-\[68px\]/);
});

test("canvas rail toolbar keeps Text without Typography entry points", () => {
  const source = readFileSync(resolve(import.meta.dirname, "canvas-rail-toolbar.tsx"), "utf8");

  assert.match(source, /activateCanvasTextTool\(editor\)/);
  assert.doesNotMatch(source, /rail\.copy\.typography/);
  assert.doesNotMatch(source, /rail\.shapeTools\.typography/);
  assert.doesNotMatch(source, /createTypographyShapeAtViewportCenter/);
});
