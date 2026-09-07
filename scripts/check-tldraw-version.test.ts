import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("tldraw and every companion package stay pinned to 3.15.6", () => {
  const web = JSON.parse(
    readFileSync(new URL("../apps/web/package.json", import.meta.url), "utf8"),
  );
  assert.equal(web.dependencies.tldraw, "3.15.6");
  const lock = readFileSync(new URL("../pnpm-lock.yaml", import.meta.url), "utf8");
  const packages = [...lock.matchAll(/^ {2}'?((?:@tldraw\/[^@'\n]+|tldraw))@(\d+\.\d+\.\d+)/gm)];
  assert.ok(packages.length >= 8, "lockfile must contain tldraw and its companion packages");
  for (const [, name, version] of packages) assert.equal(version, "3.15.6", name);
});
