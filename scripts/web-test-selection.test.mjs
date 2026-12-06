import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  buildWebTestIndex,
  selectWebTests,
  WEB_I18N_TESTS,
  WEB_ROUTE_SMOKE_TESTS,
} from "./web-test-selection.mjs";

const FIXTURE_FILES = {
  "src/App.tsx": "export {};",
  "src/App.test.ts": "",
  "src/lib/app-route-config.ts": "export {};",
  "src/lib/app-route-config.test.ts": "",
  "src/lib/routes.ts": "export {};",
  "src/lib/routes.test.ts": "",
  "src/lib/hosting-redirects.test.ts": "",
  "src/lib/upload.ts": "export const upload = 1;",
  "src/lib/upload.test.ts": 'import { upload } from "./upload";',
  "src/lib/format-core.ts": "export const format = 1;",
  "src/unwired/orphan.ts": "export {};",
  "src/lib/unused-helper.ts": "export const unused = 1;",
  "src/components/canvas/tool.ts": "export {};",
  "src/components/canvas/tool.test.ts": "",
  "src/components/canvas/widget.ts": "export {};",
  "src/pages/home.tsx": "export {};",
  "src/pages/home.test.tsx": 'import { format } from "@/lib/format-core";',
  "src/locales/en/canvas.ts": "export {};",
  "src/i18n/index.test.ts": "",
  "src/i18n/format.test.ts": "",
  "src/lib/api-i18n.test.ts": "",
  "src/lib/locale-preference.test.ts": "",
  "src/lib/public-locale.test.ts": "",
  "src/pages/login-translation.test.ts": "",
  "marketing/lib/i18n.test.ts": "",
  "marketing/unwired/orphan.ts": "export {};",
  "marketing/data/localized-content.test.ts": "",
  "vite.config.ts": "export {};",
  "public/llms.txt": "text",
};

const fixtureRoot = mkdtempSync(join(tmpdir(), "berryon-web-selection-"));
for (const [path, contents] of Object.entries(FIXTURE_FILES)) {
  mkdirSync(join(fixtureRoot, dirname(path)), { recursive: true });
  writeFileSync(join(fixtureRoot, path), contents);
}
const index = buildWebTestIndex(fixtureRoot);

test.after(() => {
  rmSync(fixtureRoot, { recursive: true, force: true });
});

function select(changed, options = {}) {
  return selectWebTests({ changed, index, ...options });
}

test("index resolves relative and alias imports from test files", () => {
  assert.ok(index.tests.includes("src/lib/upload.test.ts"));
  assert.deepEqual(
    [...(index.directTests.get("src/lib/format-core.ts") ?? [])],
    ["src/pages/home.test.tsx"],
  );
  assert.deepEqual(
    [...(index.directTests.get("src/lib/upload.ts") ?? [])],
    ["src/lib/upload.test.ts"],
  );
});

test("colocated specs win over directory companions", () => {
  const selection = select(["src/lib/upload.ts"]);
  assert.equal(selection.mode, "focused");
  assert.ok(selection.tests.includes("src/lib/upload.test.ts"));
  assert.equal(selection.rules.get("src/lib/upload.test.ts"), "colocated");
  assert.ok(!selection.tests.includes("src/pages/home.test.tsx"));
});

test("specs importing the changed source are selected", () => {
  const selection = select(["src/lib/format-core.ts"]);
  assert.equal(selection.mode, "focused");
  assert.equal(selection.rules.get("src/pages/home.test.tsx"), "import");
});

test("a source with no locatable spec falls back to the full suite", () => {
  const selection = select(["marketing/unwired/orphan.ts"]);
  assert.equal(selection.mode, "full");
  assert.ok(selection.reasons.some((reason) => reason.startsWith("unclassified:")));
});

test("the nearest small test directory covers a source without a direct spec", () => {
  const selection = select(["src/components/canvas/widget.ts"]);
  assert.equal(selection.mode, "focused");
  assert.equal(selection.rules.get("src/components/canvas/tool.test.ts"), "directory");
});

test("route smoke tests always run when a source changes", () => {
  const selection = select(["src/lib/upload.ts"]);
  for (const testFile of WEB_ROUTE_SMOKE_TESTS) {
    assert.ok(selection.tests.includes(testFile), testFile);
  }
});

test("locale changes select the i18n set", () => {
  const selection = select(["src/locales/en/canvas.ts"]);
  assert.equal(selection.mode, "focused");
  for (const testFile of WEB_I18N_TESTS) {
    assert.ok(selection.tests.includes(testFile), testFile);
  }
});

test("explicit maps are honored before filesystem discovery", () => {
  const selection = select(["src/mapped/custom.ts"], {
    focused: new Map([["src/mapped/custom.ts", ["src/lib/upload.test.ts"]]]),
  });
  assert.equal(selection.mode, "focused");
  assert.deepEqual(selection.tests, ["src/lib/upload.test.ts"]);
});

test("build-map entries request the bundle checks", () => {
  const selection = select(["src/mapped/page.tsx"], {
    focused: new Map([["src/mapped/page.tsx", ["src/lib/upload.test.ts"]]]),
    build: new Map([["src/mapped/page.tsx", []]]),
  });
  assert.equal(selection.build, true);
});

test("infrastructure and unsupported inputs fail closed", () => {
  assert.equal(select(["vite.config.ts"]).mode, "full");
  assert.equal(select(["public/llms.txt"]).mode, "full");
  assert.equal(select(["package.json"]).mode, "full");
});

test("deleted files do not force the full suite", () => {
  const selection = select(["src/lib/removed-feature.ts"]);
  assert.equal(selection.mode, "none");
  assert.ok(selection.reasons.includes("deleted:src/lib/removed-feature.ts"));
});

test("markdown-only changes select nothing", () => {
  const selection = select(["AGENTS.md", "docs/notes.md"]);
  assert.equal(selection.mode, "none");
});

test("forceFull and an oversized selection fall back to the full suite", () => {
  assert.equal(select(["src/lib/upload.ts"], { forceFull: true }).mode, "full");

  const manyTests = Array.from({ length: 301 }, (_, position) => `src/lib/gen-${position}.test.ts`);
  const fakeIndex = {
    ...index,
    testSet: new Set(manyTests),
  };
  const selection = selectWebTests({
    changed: ["src/mapped/all.ts"],
    index: fakeIndex,
    focused: new Map([["src/mapped/all.ts", manyTests]]),
  });
  assert.equal(selection.mode, "full");
  assert.ok(selection.reasons.includes("selection-too-broad"));
});

test("CI planner keeps shared commands and inserts optional sibling contributions in order", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "ci-planner-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  for (const dependency of ["ci-scope.mjs", "web-test-selection.mjs"]) {
    symlinkSync(fileURLToPath(new URL(dependency, import.meta.url)), join(directory, dependency));
  }
  const script = join(directory, "ci-check.mjs");
  copyFileSync(new URL("./ci-check.mjs", import.meta.url), script);
  const load = (version) => import(`${pathToFileURL(script).href}?${version}`);
  const files = ["scripts/pr-policy.test.mjs"];
  const scope = { packages: [], direct_packages: [] };
  const root = ["exec", "node", "--test", ...files];
  const shared = [["check:pnpm"], ["exec", "biome", "check", ...files], root];
  const baseline = await load("baseline");
  assert.deepEqual(baseline.checkCommands("pr", scope, files), shared);
  assert.deepEqual(baseline.checkCommands("full", scope, files), [["check:pnpm"], root]);

  writeFileSync(
    join(directory, "ci-check.local.mjs"),
    `
    export const structuralCommands = (files, release) => [[release ? "release" : "pr", ...files]];
    export const rootTests = (files, position) => position === "end" ? ["extra.test.mjs"] : [];
    export const rootCommands = (files, position) => position === "end" ? [["extra-root"]] : [];
    export const afterTypecheckCommands = files => [["extra-typecheck", ...files]];
  `,
  );
  const extended = await load("extended");
  const roots = [[...root, "extra.test.mjs"], ["extra-root"]];
  assert.deepEqual(extended.checkCommands("pr", scope, files), [
    ...shared.slice(0, 2),
    ["pr", ...files],
    ...roots,
    ["extra-typecheck", ...files],
  ]);
  assert.deepEqual(extended.checkCommands("full", scope, files), [
    ["check:pnpm"],
    ["release", ...files],
    ...roots,
  ]);
});

test("quality jobs partition the unsliced PR plan without dropping or repeating commands", async () => {
  const { checkCommands, partitionCommands } = await import("./ci-check.mjs");
  const { classifyChanges } = await import("./ci-scope.mjs");
  for (const files of [
    ["README.md"],
    ["apps/api/src/db/schema.ts"],
    ["pnpm-lock.yaml"],
    ["apps/api/src/health.test.ts", "apps/api/vitest.config.ts", "apps/web/src/App.tsx"],
    ["packages/shared/src/index.ts"],
    ["scripts/check-domain-artifacts.ts"],
  ]) {
    const apiTests = files.includes("apps/api/src/health.test.ts")
      ? [
          { path: "src/health.test.ts", project: "database" },
          { path: "src/lib/email-risk.test.ts", project: "unit" },
        ]
      : [];
    const plan = checkCommands("pr", classifyChanges(files), files, { apiTests });
    const jobs = partitionCommands(plan, apiTests);
    const ordered = (commands) => commands.map((command) => JSON.stringify(command)).sort();
    assert.deepEqual(ordered(Object.values(jobs).flat()), ordered(plan), files.join(", "));
    if (apiTests.length) {
      assert.ok(jobs.static.some((cmd) => cmd.includes("--project") && cmd.includes("unit")));
      assert.ok(jobs.database.some((cmd) => cmd.includes("src/health.test.ts")));
      assert.ok(jobs.database.some((cmd) => cmd.includes("db:push:test")));
      assert.ok(jobs.web.some((cmd) => cmd.includes("build:bundle")));
      assert.ok(jobs.web.some((cmd) => cmd.includes("check:domain-artifacts")));
    }
  }
});
