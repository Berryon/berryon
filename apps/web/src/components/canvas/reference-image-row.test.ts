import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "reference-image-row.tsx"), "utf8");

test("reference image add menu stays outside the horizontal scroller", () => {
  const scrollerStart = source.indexOf("overflow-x-auto");
  const addMenuStart = source.indexOf("<DropdownMenu>", scrollerStart);

  assert.notEqual(scrollerStart, -1, "reference thumbnails should remain horizontally scrollable");
  assert.notEqual(addMenuStart, -1, "reference add menu should be rendered");

  const layoutBeforeMenu = source.slice(scrollerStart, addMenuStart);
  const referencesEnd = layoutBeforeMenu.lastIndexOf("})}");
  const scrollerEnd = layoutBeforeMenu.lastIndexOf("</div>");

  assert.ok(
    scrollerEnd > referencesEnd,
    "close the thumbnail scroller before rendering the add menu so the menu is not clipped",
  );
});

test("reference image add menu uses viewport collision handling", () => {
  assert.match(source, /DropdownMenuContent/);
  assert.doesNotMatch(source, /absolute left-0 top-full/);
});

test("reference image rows keep their floating bars inside narrow viewports", () => {
  const responsiveMinWidth = /minWidth: "min\(480px, calc\(100vw - 48px\)\)"/;
  const floatingBar = readFileSync(resolve(import.meta.dirname, "floating-action-bar.tsx"), "utf8");
  const videoEditBar = readFileSync(resolve(import.meta.dirname, "video-edit-bar.tsx"), "utf8");

  assert.match(floatingBar, responsiveMinWidth);
  assert.match(videoEditBar, responsiveMinWidth);
});
