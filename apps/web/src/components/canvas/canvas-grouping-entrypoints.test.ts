import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { getDefaultCanvasUserPreferences } from "./canvas-user-preferences";

test("canvas defaults enable snap mode and paste-at-cursor", () => {
  assert.deepEqual(getDefaultCanvasUserPreferences("light"), {
    colorScheme: "light",
    isPasteAtCursorMode: true,
    isSnapMode: true,
  });
});

test("canvas context menu exposes grouping and snap entrypoints", () => {
  const source = readFileSync(resolve(import.meta.dirname, "canvas-context-menu.tsx"), "utf8");

  assert.match(source, /GroupMenuItem/);
  assert.match(source, /UngroupMenuItem/);
  assert.match(source, /ToggleSnapModeItem/);
});
