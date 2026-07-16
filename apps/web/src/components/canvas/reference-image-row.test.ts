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
