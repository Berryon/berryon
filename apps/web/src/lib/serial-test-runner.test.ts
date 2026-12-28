import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const runner = resolve(import.meta.dirname, "../../scripts/run-serial-tests.mjs");
const header = `import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { state } from "./state.mjs";
`;

function runFiles(t: test.TestContext, files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "serial-tests-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "state.mjs"), "export const state = { value: 0 };");
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), header + body);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const paths = Object.keys(files).map((name) => join(dir, name));
  return spawnSync(process.execPath, ["--test-force-exit", runner, ...paths], {
    encoding: "utf8",
    env,
  });
}

const pollute = `const realTimeout = globalThis.setTimeout;
test("pollutes", () => {
  state.value = 1;
  globalThis.fetch = null;
  globalThis.leaked = true;
  process.env.SERIAL_LEAK = "1";
  mock.timers.enable({ apis: ["setTimeout"] });
  assert.notEqual(globalThis.setTimeout, realTimeout);
});`;

test("each file starts with fresh modules, globals, env and timers", (t) => {
  const result = runFiles(t, {
    "a.mjs": pollute,
    "b.mjs": `test("clean", async () => {
  assert.equal(state.value, 0);
  assert.equal(typeof globalThis.fetch, "function");
  assert.equal(globalThis.leaked, undefined);
  assert.equal(process.env.SERIAL_LEAK, undefined);
  await new Promise((done) => setTimeout(done, 1));
});`,
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /pass 4/);
});

test("a failing test, a broken import and a late rejection each fail the run", (t) => {
  const passing = 'test("ok", () => {});';
  for (const body of [
    'test("bad", () => assert.fail("expected"));',
    'await import("./missing.mjs");',
    'test("late", () => { setTimeout(() => Promise.reject(new Error("late")), 5); });',
  ]) {
    const slow = 'test("slow", () => new Promise((done) => setTimeout(done, 50)));';
    const result = runFiles(t, { "a.mjs": body, "b.mjs": passing + slow });
    assert.notEqual(result.status, 0, body);
    assert.match(result.stdout, /slow/, body);
  }
});
