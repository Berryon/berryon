import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

const toolbarSource = read("./floating-toolbar.tsx");
const moreMenuSource = read("./floating-toolbar-more-menu.tsx");
const toolsSource = read("./crop-aware-canvas-tools.tsx");
const dialogSource = read("./image-compress-dialog.tsx");
const handlerSource = read("../../lib/image-compress-handler.ts");

test("More menu exposes Compress in a non-AI File group before Manage", () => {
  const aiToolsIndex = moreMenuSource.indexOf("floatingToolbar.aiTools");
  const fileGroupIndex = moreMenuSource.indexOf("floatingToolbar.fileGroup");
  const organizeIndex = moreMenuSource.indexOf("floatingToolbar.organize");

  assert.ok(aiToolsIndex >= 0);
  assert.ok(fileGroupIndex > aiToolsIndex);
  assert.ok(organizeIndex > fileGroupIndex);
  assert.match(moreMenuSource, /onSelect=\{onCompress\}/);
  assert.match(moreMenuSource, /floatingToolbar\.compressNoCredits/);
});

test("floating toolbar forwards compress only for ready image shapes", () => {
  assert.match(toolbarSource, /onStartCompress\?: \(shapeId: TLShapeId\) => void/);
  assert.match(toolbarSource, /onStartCompress\?\.\(shape\.id\)/);
  assert.match(toolbarSource, /onCompress=\{handleCompress\}/);
  for (const blocked of ["generating", "decomposing", "uploading", "draft"]) {
    assert.match(toolbarSource, new RegExp(`meta\\?\\.source === "${blocked}"`));
  }
});

test("canvas tools own the compress dialog so toolbar unmounting cannot close it", () => {
  assert.match(toolsSource, /import \{ ImageCompressDialog \}/);
  assert.match(toolsSource, /const \[compressShapeId, setCompressShapeId\]/);
  const imageEditingModes = /const isEditingImage =([^;]+);/.exec(toolsSource)?.[1];
  assert.ok(imageEditingModes);
  assert.ok(imageEditingModes.split("||").some((mode) => mode.trim() === "compressShapeId"));
  assert.match(toolsSource, /\{!isEditingImage\s*&&\s*\(\s*<FloatingToolbar\b/);
  assert.match(toolsSource, /onStartCompress=\{startImageCompress\}/);
  assert.match(
    toolsSource,
    /\{projectId\s*&&\s*compressShapeId\s*\?\s*\(\s*<ImageCompressDialog\b/,
  );
  assert.match(toolsSource, /shapeId=\{compressShapeId\}/);
});

test("compress dialog guards canvas shortcuts and uses the shared CDN image", () => {
  assert.match(dialogSource, /event\.key === "Delete" \|\| event\.key === "Backspace"/);
  assert.match(dialogSource, /stopImmediatePropagation\(\)/);
  assert.match(dialogSource, /<CdnImage/);
  assert.match(dialogSource, /encoded\.status !== "ready"/);
  assert.match(dialogSource, /compressDownloadFallback/);
});

test("compressed copy is created only after the upload confirms", () => {
  const uploadIndex = handlerSource.indexOf("await uploadCompressedImage(");
  const createAssetsIndex = handlerSource.indexOf("editor.createAssets(");
  const historyIndex = handlerSource.indexOf("editor.markHistoryStoppingPoint()");
  const placeIndex = handlerSource.indexOf("placeNextToShape(");
  const saveIndex = handlerSource.indexOf("requestCanvasSave()");

  assert.ok(uploadIndex >= 0 && uploadIndex < createAssetsIndex);
  assert.ok(historyIndex >= 0 && historyIndex < createAssetsIndex);
  assert.ok(placeIndex >= 0 && placeIndex < createAssetsIndex);
  assert.ok(saveIndex > createAssetsIndex);
  assert.match(handlerSource, /compressedFromShapeId: sourceShape\.id/);
  assert.match(handlerSource, /source: "uploaded"/);
});
