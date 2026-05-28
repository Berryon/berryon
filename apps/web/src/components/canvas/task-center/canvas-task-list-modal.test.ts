import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./canvas-task-list-modal.tsx"), "utf8");

test("publish payload sends the selected public category and no tags", () => {
  assert.match(source, /publicCategorySlug:\s*draft\.publicCategorySlug/);
  assert.match(source, /tags:\s*\[\]/);
  assert.doesNotMatch(source, /parsePublishTags|tagsInput/);
});
