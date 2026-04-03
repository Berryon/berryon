import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("shape style toolbar supports only the intended single-select tldraw families", () => {
  const source = readFileSync(resolve(import.meta.dirname, "shape-style-toolbar.tsx"), "utf8");

  assert.match(source, /const SHAPE_STYLE_CONTROLS = \{/);
  assert.match(source, /geo:\s*\["color", "fill", "dash", "opacity"\]/);
  assert.match(source, /line:\s*\["color", "dash", "opacity"\]/);
  assert.match(source, /arrow:\s*\["color", "dash", "opacity"\]/);
  assert.match(source, /selectedShapes\.length !== 1/);
  assert.match(
    source,
    /shape\.type !== "geo" && shape\.type !== "line" && shape\.type !== "arrow"/,
  );
});

test("shape style toolbar reads and applies the shared tldraw styles we agreed to expose", () => {
  const source = readFileSync(resolve(import.meta.dirname, "shape-style-toolbar.tsx"), "utf8");
  const primitivesSource = readFileSync(
    resolve(import.meta.dirname, "shape-style-toolbar-primitives.tsx"),
    "utf8",
  );

  assert.match(source, /TooltipProvider delayDuration=\{120\}/);
  assert.match(source, /ShapeStyleTriggerButton/);
  assert.match(source, /DefaultColorStyle/);
  assert.match(source, /DefaultFillStyle/);
  assert.match(source, /DefaultDashStyle/);
  assert.match(source, /editor\.getSharedStyles\(\)/);
  assert.match(source, /editor\.getSharedOpacity\(\)/);
  assert.match(source, /editor\.setStyleForSelectedShapes\(DefaultColorStyle/);
  assert.match(source, /editor\.setStyleForSelectedShapes\(DefaultFillStyle/);
  assert.match(source, /editor\.setStyleForSelectedShapes\(DefaultDashStyle/);
  assert.match(source, /editor\.setOpacityForSelectedShapes\(/);
  assert.match(source, /stroke=\{activeColorTheme\.solid\}/);
  assert.match(source, /<OpacityPreview[\s\S]*opacity=\{currentOpacity\}[\s\S]*compact/);
  assert.match(primitivesSource, /forwardRef<HTMLButtonElement, ShapeStyleTriggerButtonProps>/);
  assert.match(primitivesSource, /\{\.\.\.props\}/);
  assert.match(primitivesSource, /function TooltipWrap/);
  assert.match(primitivesSource, /function OpacityPreview/);
});

test("tldraw canvas mounts the dedicated shape style toolbar alongside the floating chrome", () => {
  const source = readFileSync(resolve(import.meta.dirname, "tldraw-canvas.tsx"), "utf8");

  assert.match(source, /import \{ ShapeStyleToolbar \} from "\.\/shape-style-toolbar"/);
  assert.match(source, /<ShapeStyleToolbar \/>/);
});
