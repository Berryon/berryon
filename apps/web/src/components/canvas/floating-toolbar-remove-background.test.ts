import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const toolbarSource = readFileSync(new URL("./floating-toolbar.tsx", import.meta.url), "utf8");
const moreMenuSource = readFileSync(
  new URL("./floating-toolbar-more-menu.tsx", import.meta.url),
  "utf8",
);
const source = readFileSync(
  new URL("./use-toolbar-remove-background.tsx", import.meta.url),
  "utf8",
);
const handler = source.slice(
  source.indexOf("const handleRemoveBackground"),
  source.indexOf("return { handleRemoveBackground"),
);

test("background removal gives immediate feedback and prevents duplicate submission", () => {
  const lockIndex = handler.indexOf("setIsRemovingBackground(true)");
  const placeholderIndex = handler.indexOf("createPlaceholderShape");
  const submitIndex = handler.indexOf("await submitBgRemoveTask");
  const clearSelectionIndex = handler.indexOf("editor.selectNone()");

  assert.match(handler, /if \(isRemovingBackground\) return/);
  assert.ok(lockIndex >= 0 && lockIndex < placeholderIndex);
  assert.ok(placeholderIndex < submitIndex);
  assert.ok(submitIndex < clearSelectionIndex);
  assert.match(handler, /removePlaceholderShape\(editor, placeholderShapeId\)/);
  assert.match(source, /return \{ handleRemoveBackground, isRemovingBackground \}/);
  assert.match(toolbarSource, /isRemovingBackground=\{isRemovingBackground\}/);
  assert.match(moreMenuSource, /disabled=\{isRemovingBackground\}/);
  assert.match(moreMenuSource, /aria-busy=\{isRemovingBackground\}/);
  assert.match(moreMenuSource, /isRemovingBackground\s*\?\s*\(?\s*<BerryOrbit/);
});
