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

test("task center uses bounded browse instead of draining every task page on open", () => {
  assert.doesNotMatch(source, /loadAllTaskPages/);
  assert.match(source, /browseProjectTasks\(projectId\)/);
  assert.match(source, /refreshTasks\(\[initialTaskId\], \{ includePayload: true \}\)/);
  assert.match(source, /handleLoadMoreTasks/);
});
