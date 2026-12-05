import assert from "node:assert/strict";
import test from "node:test";
import {
  CANVAS_BACKGROUND_THEMES,
  DEFAULT_CANVAS_BACKGROUND_THEME_ID,
  isCanvasBackgroundThemeId,
} from "./canvas-background-themes";

test("canvas background themes have unique ids and valid CSS colors", () => {
  const ids = CANVAS_BACKGROUND_THEMES.map((theme) => theme.id);

  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes(DEFAULT_CANVAS_BACKGROUND_THEME_ID));

  for (const theme of CANVAS_BACKGROUND_THEMES) {
    assert.match(theme.background, /^#[0-9a-f]{6}$/i);
    assert.match(theme.dot, /^rgba\(/);
    assert.equal(isCanvasBackgroundThemeId(theme.id), true);
  }
});

test("unknown canvas background theme ids are rejected", () => {
  assert.equal(isCanvasBackgroundThemeId("unknown"), false);
  assert.equal(isCanvasBackgroundThemeId(null), false);
});
