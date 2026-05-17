import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./projects.tsx"), "utf8");

test("projects page does not expose the experimental brand canvas entrypoint", () => {
  assert.doesNotMatch(source, /handleCreateBrandCanvas/);
  assert.doesNotMatch(source, /newBrandCanvas/);
  assert.doesNotMatch(source, /getBrandSetupRoute/);
});
