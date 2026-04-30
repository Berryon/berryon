import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("video duration controls use the shared slider in canvas and home settings", () => {
  const settingsPanel = readFileSync(resolve(import.meta.dirname, "settings-panel.tsx"), "utf8");
  const storyboardVideoMode = readFileSync(
    resolve(import.meta.dirname, "storyboard-table-floating-bar/video-mode.tsx"),
    "utf8",
  );

  assert.match(settingsPanel, /<VideoDurationSlider/);
  assert.match(storyboardVideoMode, /<VideoDurationSlider/);
  assert.doesNotMatch(settingsPanel, /<select[\s\S]*settings\.duration/);
  assert.doesNotMatch(storyboardVideoMode, /<select[\s\S]*storyboardBar\.duration/);
});
