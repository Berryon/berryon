import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./publish-settings-step.tsx"), "utf8");

test("publish settings uses controlled explore categories instead of freeform tags", () => {
  assert.match(source, /useExploreCategories/);
  assert.match(source, /publicCategorySlug/);
  assert.match(source, /SelectItem/);
  assert.doesNotMatch(source, /tagsInput|publish-tags|fields\.tags|placeholders\.tags/);
});
