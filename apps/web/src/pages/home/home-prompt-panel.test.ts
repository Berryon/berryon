import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./home-prompt-panel.tsx"), "utf8");

test("home prompt panel keeps the composer clean without a featured model strip", () => {
  assert.doesNotMatch(source, /FEATURED_MODELS/);
  assert.doesNotMatch(source, /home\.poweredBy/);
  assert.match(source, /home\.brandKitIntro\.label/);
  assert.match(source, /to=\{ROUTES\.BRAND_KITS\}/);
});
