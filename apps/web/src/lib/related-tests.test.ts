import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test, { type TestContext } from "node:test";
import { pathToFileURL } from "node:url";

type Selection = string[] | { all: true; reason: string };

const webRoot = resolve(import.meta.dirname, "../..");
const selector = pathToFileURL(join(webRoot, "scripts/related-tests.mjs")).href;
const { selectRelatedTests } = (await import(selector)) as {
  selectRelatedTests: (input: { root: string; changed: string[] }) => Selection;
};

const base = {
  "apps/web/package.json": JSON.stringify({
    name: "@repo/web",
    dependencies: { "@repo/shared": "workspace:*", react: "19" },
    devDependencies: { esbuild: "1" },
  }),
  "apps/web/tsconfig.json": JSON.stringify({
    compilerOptions: { paths: { "@/*": ["./src/*"] } },
  }),
  "apps/web/scripts/run-tests.mjs": 'const preload = "./scripts/preload.mjs";',
  "apps/web/scripts/preload.mjs": 'import "../src/setup.ts";',
  "apps/web/src/setup.ts": "export {};",
  "packages/shared/package.json": JSON.stringify({
    name: "@repo/shared",
    exports: { ".": "./src/index.ts", "./deep": { types: "./no.d.ts", default: "./src/deep.ts" } },
  }),
  "packages/shared/src/index.ts": 'export * from "./money";',
  "packages/shared/src/money.ts": "export const money = 1;",
  "packages/shared/src/deep.ts": "export const deep = 1;",
  "apps/web/src/other.ts": "export const other = 1;",
  "apps/web/src/other.test.ts": 'import "./other";',
};

function select(t: TestContext, files: Record<string, string>, ...changed: string[]) {
  const root = mkdtempSync(join(tmpdir(), "related-tests-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, content] of Object.entries({ ...base, ...files })) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return selectRelatedTests({ root, changed });
}

function assertAll(selection: Selection, reason: RegExp) {
  assert.ok(!Array.isArray(selection), `expected all tests, got ${JSON.stringify(selection)}`);
  assert.match(selection.reason, reason);
}

const importCases: Record<string, [source: string, changed: string, content: string]> = {
  "a direct import": ['import { a } from "./a";', "apps/web/src/a.ts", "export const a = 1;"],
  "an empty re-export": ['export {} from "./a";', "apps/web/src/a.ts", "export {};"],
  "an alias": ['import { a } from "@/a";', "apps/web/src/a.tsx", "export const a = 1;"],
  "an index file": ['import "./dir";', "apps/web/src/dir/index.ts", "export {};"],
  "a .js specifier for a .ts file": ['import "./a.js";', "apps/web/src/a.ts", "export {};"],
  "a dynamic import": ['await import("./a");', "apps/web/src/a.ts", "export {};"],
  "a worker query": ['await import("./a?worker&inline");', "apps/web/src/a.ts", "export {};"],
  "import.meta.glob": [
    'import.meta.glob(["./entries/*.ts", "!./entries/x.ts"], { eager: true });',
    "apps/web/src/entries/a.ts",
    "export {};",
  ],
  "a JSON import": [
    'import data from "./data.json" with { type: "json" };',
    "apps/web/src/data.json",
    "{}",
  ],
  "a CSS import": ['import "./a.css";', "apps/web/src/a.css", "a { color: red }"],
  "a workspace package": [
    'import { money } from "@repo/shared";',
    "packages/shared/src/money.ts",
    "export const money = 2;",
  ],
  "a package subpath": [
    'import { deep } from "@repo/shared/deep";',
    "packages/shared/src/deep.ts",
    "export const deep = 2;",
  ],
};

for (const [name, [source, changed, content]] of Object.entries(importCases)) {
  test(`${name} selects the importing test only`, (t) => {
    const files = { "apps/web/src/subject.test.ts": source, [changed]: content };
    assert.deepEqual(select(t, files, changed), ["src/subject.test.ts"]);
  });
}

test("changes travel through imports, re-exports and nested CSS", (t) => {
  const files = {
    "apps/web/src/leaf.ts": "export const leaf = 1;",
    "apps/web/src/barrel.ts": 'export { leaf } from "./leaf";',
    "apps/web/src/view.tsx": 'import "./view.css"; import { leaf } from "./barrel";',
    "apps/web/src/view.css": '@import "./theme.css";',
    "apps/web/src/theme.css": "a { color: red }",
    "apps/web/marketing/view.test.tsx": 'import "../src/view";',
  };
  assert.deepEqual(select(t, files, "apps/web/src/leaf.ts"), ["marketing/view.test.tsx"]);
  assert.deepEqual(select(t, files, "apps/web/src/theme.css"), ["marketing/view.test.tsx"]);
});

const outside = {
  "apps/api/package.json": JSON.stringify({
    name: "@repo/api",
    exports: { "./client": "./dist/client.js" },
  }),
  "apps/api/src/client.ts": 'import type app from "./index";',
  "apps/api/src/index.ts": 'import "./gone";',
  "apps/api/src/index.test.ts": "export {};",
  "apps/api/drizzle/0001.sql": "",
  "apps/worker/package.json": JSON.stringify({ name: "@repo/worker" }),
  "scripts/tool.mjs": "",
  "knip.json": "{}",
  "apps/web/tsconfig.json": JSON.stringify({
    compilerOptions: { paths: { "@repo/api/client": ["../api/src/client.ts"] } },
  }),
  "apps/web/src/api.test.ts": 'import { client } from "@repo/api/client";',
  "apps/web/src/reads.test.ts": 'import { readFileSync } from "node:fs";',
};

test("files outside the Web graph select only the tests that can read files", (t) => {
  for (const path of [
    "apps/api/src/index.ts",
    "apps/api/src/index.test.ts",
    "apps/api/drizzle/0001.sql",
    "apps/worker/package.json",
    "apps/worker/src/deleted.ts",
    "packages/shared/src/money.test.ts",
    "scripts/tool.mjs",
    ".github/workflows/deleted.yml",
    "knip.json",
  ]) {
    const files = { ...outside, "packages/shared/src/money.test.ts": "export {};" };
    assert.deepEqual(select(t, files, path), ["src/reads.test.ts"], path);
  }
  assert.deepEqual(select(t, outside, "apps/api/src/client.ts"), [
    "src/api.test.ts",
    "src/reads.test.ts",
  ]);
});

test("unexplained files in a package Web imports run every test", (t) => {
  const files = { ...outside, "apps/api/src/data.txt": "" };
  assertAll(select(t, files, "apps/api/src/deleted.ts"), /deleted/);
  assertAll(select(t, files, "apps/api/package.json"), /configuration/);
  assertAll(select(t, files, "apps/api/src/data.txt"), /not in the import graph/);
});

test("a changed test runs, and a module nobody tests selects nothing", (t) => {
  const files = { "apps/web/src/alone.ts": "export {};" };
  assert.deepEqual(select(t, files, "apps/web/src/other.test.ts"), ["src/other.test.ts"]);
  assert.deepEqual(select(t, files, "apps/web/src/alone.ts"), []);
});

test("tests that can read files or compute imports always run", (t) => {
  const files = {
    "apps/web/src/reads.test.ts": 'import { readFileSync } from "node:fs";',
    "apps/web/src/helper.ts": 'import { spawnSync } from "node:child_process";',
    "apps/web/src/helped.test.ts": 'import "./helper";',
    "apps/web/src/bundles.test.ts": 'import { buildSync } from "esbuild";',
    "apps/web/src/computed.test.ts": 'const path = "./x"; await import(path);',
    "apps/web/src/missing.test.ts": 'import "./gone";',
  };
  assert.deepEqual(select(t, files, "apps/web/src/other.ts"), [
    "src/bundles.test.ts",
    "src/computed.test.ts",
    "src/helped.test.ts",
    "src/missing.test.ts",
    "src/other.test.ts",
    "src/reads.test.ts",
  ]);
});

test("anything the graph cannot explain runs every test", (t) => {
  const files = {
    "pnpm-lock.yaml": "",
    "apps/web/vite.config.ts": "export default {};",
    "apps/web/public/robots.txt": "",
    "apps/web/src/notes.md": "",
    "apps/web/src/broken.ts": 'import "./gone";',
    "apps/web/src/invalid.ts": "export const = ;",
  };
  const cases: [string, RegExp][] = [
    ["apps/web/package.json", /configuration/],
    ["apps/web/tsconfig.json", /configuration/],
    ["apps/web/vite.config.ts", /configuration/],
    ["pnpm-lock.yaml", /configuration/],
    ["package.json", /configuration/],
    ["tsconfig.base.json", /configuration/],
    [".nvmrc", /configuration/],
    ["patches/a.patch", /configuration/],
    ["apps/web/public/robots.txt", /not in the import graph/],
    ["apps/web/src/notes.md", /not in the import graph/],
    ["apps/web/src/deleted.ts", /deleted/],
    ["../outside.ts", /outside the repository/],
    ["apps/web/scripts/run-tests.mjs", /test runner/],
    ["apps/web/scripts/preload.mjs", /test runner/],
    ["apps/web/src/setup.ts", /test runner/],
    ["apps/web/src/broken.ts", /\.\/gone/],
    ["apps/web/src/invalid.ts", /does not parse/],
  ];
  for (const [path, reason] of cases) {
    assertAll(select(t, files, "apps/web/src/other.ts", path), reason);
  }
  assertAll(select(t, files), /no changed files/);
  assertAll(select(t, { "apps/web/tsconfig.json": "{" }, "apps/web/src/other.ts"), /graph failed/);
});

test("--related lists fewer than all tests for a change in this repository", () => {
  const self = "src/lib/related-tests.test.ts";
  const result = spawnSync(
    process.execPath,
    ["scripts/run-tests.mjs", "--related", `apps/web/${self}`, "--list"],
    { cwd: webRoot, encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  const [, selected, total] = /(\d+) of (\d+) test files relate/.exec(result.stdout) ?? [];
  assert.ok(Number(selected) < Number(total), result.stdout);
  assert.ok(result.stdout.split("\n").includes(self), result.stdout);
});
