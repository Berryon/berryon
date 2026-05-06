import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "./download-utils.ts"), "utf8");

test("download utilities lazy-load jszip for archive exports", () => {
  assert.doesNotMatch(source, /import JSZip from "jszip";/);
  assert.match(source, /const \{ default: JSZip \} = await import\("jszip"\);/);
});
