import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, onTestFinished, test } from "vitest";

const sourcesForTestSelection = () => import("./fresh-file-setup");
void sourcesForTestSelection;

const apiRoot = resolve(import.meta.dirname, "../..");
const header = `import { expect, test, vi } from "vitest";
import { state } from "./state";
import { label } from "./label";
`;

function runShared(files: Record<string, string>, setupFiles: string[]) {
  const parent = join(apiRoot, ".local");
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(join(parent, "fresh-file-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const config = {
    test: { root: dir, isolate: false, maxWorkers: 1, setupFiles, sequence: { shuffle: false } },
  };
  writeFileSync(join(dir, "vitest.config.mjs"), `export default ${JSON.stringify(config)};`);
  writeFileSync(join(dir, "state.ts"), "export const state = { value: 0 };");
  writeFileSync(join(dir, "label.ts"), 'export const label = "real";');
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), header + body);
  const vitest = join(apiRoot, "node_modules/vitest/vitest.mjs");
  const args = [vitest, "run", "--reporter=json", "--config", join(dir, "vitest.config.mjs")];
  const { stdout } = spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8" });
  const { numPassedTests, numFailedTests } = JSON.parse(stdout);
  return { numPassedTests, numFailedTests };
}

const visit = `vi.mock("./label", () => ({ label: "mocked" }));
test("starts clean, then pollutes", () => {
  expect(state.value).toBe(0);
  expect(process.env.FRESH_FILE_LEAK).toBeUndefined();
  expect(typeof globalThis.fetch).toBe("function");
  expect(vi.isFakeTimers()).toBe(false);
  expect(process.listenerCount("SIGUSR2")).toBe(0);
  vi.stubEnv("FRESH_FILE_STUB", "1");
  vi.unstubAllEnvs();
  expect(process.env.FRESH_FILE_STUB).toBeUndefined();
  state.value = 1;
  process.env.FRESH_FILE_LEAK = "1";
  process.on("SIGUSR2", () => {});
  vi.useFakeTimers();
  Object.assign(globalThis, { fetch: null });
  process.env = { ...process.env };
});`;
const files = {
  "a.test.ts": visit,
  "b.test.ts": visit,
  "c.test.ts": `test("module mocks do not leak", () => expect(label).toBe("real"));
setInterval(() => { process.env.FRESH_FILE_TICK = "1"; }, 1);`,
  "d.test.ts": `test("intervals stop with their file", async () => {
  await new Promise((done) => setTimeout(done, 20));
  expect(process.env.FRESH_FILE_TICK).toBeUndefined();
});`,
};

test("files sharing a worker start with fresh modules, mocks, env, timers and globals", () => {
  const fresh = runShared(files, [join(import.meta.dirname, "fresh-file-setup.ts")]);
  expect(fresh).toEqual({ numPassedTests: 4, numFailedTests: 0 });
  expect(runShared(files, []).numFailedTests).toBeGreaterThan(0);
});

test("mocks from finished files are released", () => {
  const holdAndCheck = `import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
const shared = process as unknown as { mocks?: WeakRef<object>[] };
const earlier = shared.mocks ?? [];
shared.mocks = [...earlier, new WeakRef(vi.fn(() => state))];
test("holds no mock from an earlier file", async () => {
  await new Promise((done) => setTimeout(done, 20));
  setFlagsFromString("--expose-gc");
  runInNewContext("gc")();
  expect(earlier.filter((mock) => mock.deref())).toEqual([]);
});`;
  const pair = { "a.test.ts": holdAndCheck, "b.test.ts": holdAndCheck };
  const fresh = runShared(pair, [join(import.meta.dirname, "fresh-file-setup.ts")]);
  expect(fresh).toEqual({ numPassedTests: 2, numFailedTests: 0 });
});
