import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const notifierSource = readFileSync(resolve(import.meta.dirname, "update-notifier.tsx"), "utf8");
const viteConfigSource = readFileSync(
  resolve(import.meta.dirname, "../../../vite.config.ts"),
  "utf8",
);

test("app updates use a build-unique version and poll while the app remains open", () => {
  assert.match(viteConfigSource, /const builtAt = new Date\(\)\.toISOString\(\)/);
  assert.match(viteConfigSource, /const appVersion = builtAt/);
  assert.doesNotMatch(viteConfigSource, /return "dev"/);
  assert.match(
    notifierSource,
    /window\.setInterval\(checkForUpdate, APP_VERSION_CHECK_INTERVAL_MS\)/,
  );
  assert.match(notifierSource, /window\.clearInterval\(intervalId\)/);
});
