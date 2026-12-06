import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const DATA_DIR = resolve(import.meta.dirname, "../../marketing/data/oss-releases");
const PAGE_PATH = resolve(import.meta.dirname, "oss-releases.tsx");

test("oss-releases page uses isolated ossReleaseEntries data and preserves ChangelogStory layout", () => {
  const source = readFileSync(PAGE_PATH, "utf8");

  assert.match(
    source,
    /import \{ ossReleaseEntries \} from "\.\.\/\.\.\/marketing\/data\/oss-releases"/,
  );
  assert.doesNotMatch(source, /marketing\/data\/changelog["']/);
  assert.match(source, /<ChangelogStory\b/);
  assert.match(source, /https:\/\/github\.com\/Berryon\/berryon\/releases/);
});

test("oss-releases data directory ships v1.0.0 and contains no sensitive or Cloud-only terms", () => {
  const files = readdirSync(DATA_DIR)
    .filter((name) => name.startsWith("v") && name.endsWith(".ts"))
    .sort();

  assert.ok(files.includes("v1-0-0-open-source-release.ts"), "v1.0.0 release entry must exist");
  assert.ok(files.length >= 70, `expected cleaned historical entries, found ${files.length}`);

  const forbidden = /\b(?:TapNow|ComfyUI|Zeabur|Feishu|Lark|berryon-cloud|Howell5)\b|\/Users\//i;
  for (const file of files) {
    const content = readFileSync(resolve(DATA_DIR, file), "utf8");
    assert.doesNotMatch(content, forbidden, `unexpected internal term in ${file}`);
  }
});
