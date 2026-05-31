import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./use-explore.ts"), "utf8");

test("explore hooks can route public listing reads to dev mock data", () => {
  assert.match(source, /shouldUseMockExplore/);
  assert.match(source, /getMockExploreCategories/);
  assert.match(source, /listMockExploreWorks/);
  assert.match(source, /mockExploreEnabled/);
});
