import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const webRoot = resolve(import.meta.dirname, "../..");

function runTargets(...targets: string[]) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, ["scripts/run-tests.mjs", ...targets], {
    cwd: webRoot,
    encoding: "utf8",
    env,
  });
}

test("a directory runs every test file inside it and prints each test", () => {
  const dir = "src/lib/image-assets";
  const files = readdirSync(resolve(webRoot, dir)).filter((name) => name.endsWith(".test.ts"));
  const result = runTargets(dir, `${dir}/${files[0]}`);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, new RegExp(`\\[web:test\\] ${files.length} files`));
  assert.match(result.stdout, /✔ /);
});

test("a quoted glob selects matching files", () => {
  const result = runTargets("src/lib/image-assets/place*.test.ts");
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /\[web:test\] 1 files/);
});

test("a path without tests fails with a clear message", () => {
  for (const target of ["src/lib/missing.test.ts", "public"]) {
    const result = runTargets(target);
    assert.equal(result.status, 1);
    assert.match(result.stderr, new RegExp(`No web test files match ${target}`));
  }
});
