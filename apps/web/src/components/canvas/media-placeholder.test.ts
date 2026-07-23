import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./media-placeholder.tsx"), "utf8");

test("placeholder dimensions are layout-only and are not presented as output pixels", () => {
  assert.match(source, /frameWidth: number/);
  assert.match(source, /frameHeight: number/);
  assert.match(source, /width: frameWidth/);
  assert.match(source, /height: frameHeight/);
  assert.doesNotMatch(source, /Math\.round\(frameWidth\)/);
  assert.doesNotMatch(source, /Math\.round\(frameHeight\)/);
  assert.doesNotMatch(source, /×/);
});
