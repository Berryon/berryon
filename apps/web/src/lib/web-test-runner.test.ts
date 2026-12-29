import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import test, { type TestContext } from "node:test";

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

function fixtureDirectory(t: TestContext) {
  mkdirSync(resolve(webRoot, ".turbo"), { recursive: true });
  const dir = mkdtempSync(resolve(webRoot, ".turbo/runner-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(
    resolve(dir, "one.test.ts"),
    'import test from "node:test"; test("first fixture", () => {});',
  );
  writeFileSync(
    resolve(dir, "two.test.ts"),
    'import test from "node:test"; test("second fixture", () => { void globalThis; });',
  );
  return `.turbo/${basename(dir)}`;
}

test("a directory runs each test once even when a file is also listed", (t) => {
  const dir = fixtureDirectory(t);
  const result = runTargets(dir, `${dir}/one.test.ts`);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /\[web:test\] 2 files/);
  assert.equal(result.stdout.match(/✔ first fixture/g)?.length, 1);
  assert.equal(result.stdout.match(/✔ second fixture/g)?.length, 1);
});

test("a quoted glob selects matching files", (t) => {
  const result = runTargets(`${fixtureDirectory(t)}/on*.test.ts`);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /\[web:test\] 1 files/);
  assert.match(result.stdout, /✔ first fixture/);
  assert.doesNotMatch(result.stdout, /second fixture/);
});

test("a path without tests fails with a clear message", () => {
  for (const target of ["src/lib/missing.test.ts", "public"]) {
    const result = runTargets(target);
    assert.equal(result.status, 1);
    assert.match(result.stderr, new RegExp(`No web test files match ${target}`));
  }
});
