import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./home-prompt-panel.tsx"), "utf8");

test("home featured model strip includes Seedance 2.0", () => {
  assert.match(source, /FEATURED_MODELS/);
  assert.match(source, /id: "seedance-2\.0"/);
  assert.match(source, /label: "Seedance 2\.0"/);
});
