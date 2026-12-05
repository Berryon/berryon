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

test("only an enabled and currently pending remote import suppresses the empty state", () => {
  assert.match(canvasPageSource, /isPending: isMarketingImportPending/);
  assert.match(
    canvasPageSource,
    /const initialImportPending = shouldSuppressCanvasEmptyStateForImport\(\{/,
  );
  assert.match(canvasPageSource, /shouldLoadRemoteImport:\s*shouldLoadMarketingImportMedia/);
  assert.match(canvasPageSource, /remoteImportPending:\s*isMarketingImportPending/);
  assert.match(canvasPageSource, /initialImportPending=\{initialImportPending\}/);
  assert.doesNotMatch(canvasPageSource, /initialImportPending=\{Boolean\(importMediaId\)\}/);
  assert.match(tldrawCanvasSource, /initialImportPending\?: boolean;/);
  assert.match(tldrawCanvasSource, /Boolean\(initialImportPending\)/);
});
