import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("empty canvas exposes four direct starter actions and Brand Kit guidance", () => {
  const source = readFileSync(resolve(import.meta.dirname, "canvas-empty-state.tsx"), "utf8");
  const canvasSource = readFileSync(resolve(import.meta.dirname, "tldraw-canvas.tsx"), "utf8");

  assert.match(source, /openComposerMode\("generate-image"\)/);
  assert.match(source, /openComposerMode\("generate-video"\)/);
  assert.match(source, /openComposerMode\("agent"\)/);
  assert.match(source, /openCanvasUploadPicker\(editor\)/);
  assert.match(source, /data-agent-composer-input/);
  assert.match(source, /var\(--agent-dock-inset,0px\)/);
  assert.doesNotMatch(source, /isAgentOpen \|\|/);
  assert.match(source, /getFeatureGuideUrl\("empty_canvas"\)/);
  assert.match(source, /emptyState\.brandKitGuide\.description/);
  assert.match(canvasSource, /useAgentStore\.getState\(\)\.openPanel\(\)/);
});

test("draft media cards request persistence after creation", () => {
  const source = readFileSync(resolve(import.meta.dirname, "canvas-media-card.ts"), "utf8");

  assert.match(source, /editor\.select\(shapeId as TLShapeId\);\s+requestCanvasSave\(\);/);
});

test("empty canvas starters stay scrollable on short viewports", () => {
  const source = readFileSync(resolve(import.meta.dirname, "canvas-empty-state.tsx"), "utf8");

  assert.match(source, /overflow-y-auto/);
  assert.match(source, /my-auto/);
});

test("empty canvas hides the Cloud feature guide card in self-host mode", () => {
  const source = readFileSync(resolve(import.meta.dirname, "canvas-empty-state.tsx"), "utf8");

  assert.match(
    source,
    /\{!env\.VITE_SELF_HOST_MODE \? \([\s\S]*getFeatureGuideUrl\("empty_canvas"\)/,
  );
});
