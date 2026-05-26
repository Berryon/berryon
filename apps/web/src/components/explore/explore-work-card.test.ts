import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./explore-work-card.tsx"), "utf8");

test("explore work cards do not render author attribution", () => {
  assert.doesNotMatch(source, /showAuthor/);
  assert.doesNotMatch(source, /home\.explore\.byAuthor/);
  assert.doesNotMatch(source, /work\.author/);
});

test("explore work card does not render asset counts", () => {
  assert.doesNotMatch(source, /mediaCount/);
});
