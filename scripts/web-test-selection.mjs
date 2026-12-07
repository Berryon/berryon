/**
 * File-level Web test selection for hosted PR checks.
 *
 * The PR gate used to run the complete `@repo/web` suite whenever any Web file outside the small
 * explicit maps changed. This module narrows the run to tests that can plausibly cover the change:
 * changed tests, colocated specs, specs that import the changed source, an explicit map, or the
 * nearest small test directory. Anything it cannot classify fails closed to the full suite so a
 * future file layout cannot silently weaken the gate.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const localUrl = new URL("./ci-check.local.mjs", import.meta.url);
const local = existsSync(localUrl) ? await import(localUrl.href) : {};

export const WEB_ROOT = fileURLToPath(new URL("../apps/web/", import.meta.url));

export const WEB_ROUTE_SMOKE_TESTS = Object.freeze([
  "src/App.test.ts",
  "src/lib/app-route-config.test.ts",
  "src/lib/routes.test.ts",
  "src/lib/hosting-redirects.test.ts",
]);

export const WEB_I18N_TESTS = Object.freeze([
  "src/i18n/index.test.ts",
  "src/i18n/format.test.ts",
  "src/lib/api-i18n.test.ts",
  "src/lib/locale-preference.test.ts",
  ...(local.webLocaleTests ?? []),
  "src/pages/login-translation.test.ts",
  "marketing/lib/i18n.test.ts",
  "marketing/data/localized-content.test.ts",
]);

const WEB_DEV_LAB_TESTS = Object.freeze(
  ["agent-panel", "decompose", "layer-agent", "edit-text"].map(
    (name) => `src/pages/dev/${name}-lab.test.ts`,
  ),
);

/** Files that change how Web is built or run; any change requires the full suite. */
const WEB_INFRA_FILE =
  /^(?:package\.json|vite\.config\.ts|tsconfig(?:\.node)?\.json|react-router\.config\.ts|scripts\/css-stub-register\.mjs)$/;
const WEB_DOC_FILE = /\.md$/i;
const WEB_TEST_FILE = /\.test\.tsx?$/;
const WEB_SOURCE_FILE = /\.tsx?$/;
const WEB_LOCALE_FILE = /^(?:src\/locales\/|marketing\/data\/locales\/)/;
/** A change under these paths also affects the dev-lab specs driven by App routing. */
const WEB_ROUTE_SOURCE_FILE =
  /^src\/(?:App\.tsx|lib\/routes\.ts|lib\/app-route-config\.ts|pages\/dev\/)/;

/** Run the full suite instead when the selection stops being a meaningful narrowing. */
const MAX_SELECTED_TESTS = 300;
/** Directory companions larger than this are too coarse to select. */
const MAX_DIRECTORY_TESTS = 80;

const RESOLVE_EXTENSIONS = ["", ".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.tsx"];
const RESOLVE_STOP_DIRS = new Set([
  ".",
  "src",
  "src/lib",
  "src/pages",
  "src/components",
  "src/hooks",
  "src/stores",
  "src/i18n",
  "marketing",
  "marketing/data",
  "marketing/components",
  "marketing/lib",
]);
const TOKEN_STOP_WORDS = new Set([
  "use",
  "utils",
  "util",
  "helpers",
  "helper",
  "index",
  "page",
  "pages",
  "test",
  "tests",
  "types",
  "type",
  "config",
  "common",
  "lib",
  "src",
  "main",
  "data",
  "shared",
  "marketing",
  "components",
  "component",
  "state",
  "store",
  "core",
  "client",
  "app",
]);

function collectWebFiles(root) {
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(join(root, directory), { withFileTypes: true })) {
      const path = `${directory}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (WEB_SOURCE_FILE.test(entry.name)) files.push(path);
    }
  };
  walk("src");
  walk("marketing");
  if (existsSync(join(root, "public-routes.ts"))) files.push("public-routes.ts");
  return files;
}

function stripModuleExtension(path) {
  return path.replace(/\.(?:ts|tsx|js|jsx)$/, "");
}

function tokenizeStem(stem) {
  return stem
    .toLowerCase()
    .split(/[-_.\s]+/)
    .filter((token) => token.length >= 4 && !TOKEN_STOP_WORDS.has(token));
}

/**
 * Builds the Web test index once per process. Only test files are parsed for imports; the index
 * therefore costs one read per test file (~555 files) instead of re-reading the whole app.
 */
export function buildWebTestIndex(root = WEB_ROOT) {
  const files = collectWebFiles(root);
  const tests = files.filter((path) => WEB_TEST_FILE.test(path)).sort();
  const testSet = new Set(tests);
  const sources = new Set(files.filter((path) => WEB_SOURCE_FILE.test(path) && !testSet.has(path)));
  const testsByDir = new Map();
  for (const test of tests) {
    const directory = posix.dirname(test);
    const bucket = testsByDir.get(directory) ?? [];
    bucket.push(test);
    testsByDir.set(directory, bucket);
  }

  const readCache = new Map();
  const read = (path) => {
    if (readCache.has(path)) return readCache.get(path);
    let text = "";
    try {
      text = readFileSync(join(root, path), "utf8");
    } catch {}
    readCache.set(path, text);
    return text;
  };

  const resolveSpecifier = (fromFile, rawSpecifier) => {
    const specifier = rawSpecifier.split(/[?#]/)[0];
    let base;
    if (specifier.startsWith("@/")) base = posix.join("src", specifier.slice(2));
    else if (specifier.startsWith(".")) base = posix.join(posix.dirname(fromFile), specifier);
    else return null;
    const stem = stripModuleExtension(base);
    for (const extension of RESOLVE_EXTENSIONS) {
      const candidate = `${stem}${extension}`;
      if (existsSync(join(root, candidate))) return candidate;
    }
    return null;
  };

  const importsOf = (path) => {
    const text = read(path);
    const dependencies = new Set();
    const importPattern =
      /(?:import|export)\s+(?:[^"'()]*?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;
    for (const match of text.matchAll(importPattern)) {
      const resolved = resolveSpecifier(path, match[1] ?? match[2]);
      if (resolved) dependencies.add(resolved);
    }
    const fixturePattern = /new URL\(\s*["']([^"']+)["']\s*,\s*import\.meta\.url\s*\)/g;
    for (const match of text.matchAll(fixturePattern)) {
      const resolved = resolveSpecifier(path, match[1]);
      if (resolved) dependencies.add(resolved);
    }
    return dependencies;
  };

  const directTests = new Map();
  for (const test of tests) {
    for (const dependency of importsOf(test)) {
      if (!sources.has(dependency)) continue;
      const bucket = directTests.get(dependency) ?? new Set();
      bucket.add(test);
      directTests.set(dependency, bucket);
    }
  }

  const colocatedTests = (source) => {
    const directory = posix.dirname(source);
    const stem = stripModuleExtension(posix.basename(source));
    const prefix = directory === "." ? "" : `${directory}/`;
    const matches = [];
    for (const test of testsByDir.get(directory) ?? []) {
      const basename = stripModuleExtension(test.slice(prefix.length));
      if (basename === stem || basename.startsWith(`${stem}.`) || basename.startsWith(`${stem}-`))
        matches.push(test);
    }
    return matches;
  };

  const ancestorDirTests = (source) => {
    let directory = posix.dirname(source);
    for (let depth = 0; depth <= 2; depth += 1) {
      const testsHere = testsByDir.get(directory);
      if (testsHere) return [...testsHere];
      if (RESOLVE_STOP_DIRS.has(directory)) return [];
      directory = posix.dirname(directory);
    }
    return [];
  };

  const tokenTests = (source) => {
    const directory = posix.dirname(source);
    const tokens = tokenizeStem(stripModuleExtension(posix.basename(source)));
    if (!tokens.length) return [];
    const matches = [];
    for (const test of testsByDir.get(directory) ?? []) {
      const basename = posix.basename(test).toLowerCase();
      if (tokens.some((token) => basename.includes(token))) matches.push(test);
    }
    return matches;
  };

  return {
    root,
    tests,
    testSet,
    sources,
    testsByDir,
    directTests,
    importsOf,
    colocatedTests,
    ancestorDirTests,
    tokenTests,
  };
}

let cachedIndex;
let cachedIndexRoot;

/** Process-wide index rooted at this checkout's apps/web; tests build their own index instead. */
export function getWebTestIndex(root = resolve("apps/web")) {
  if (!cachedIndex || cachedIndexRoot !== root) {
    cachedIndex = buildWebTestIndex(root);
    cachedIndexRoot = root;
  }
  return cachedIndex;
}

/**
 * Selects the Web specs to run for a PR's changed files.
 *
 * @param {{
 *   changed: string[],
 *   index: ReturnType<typeof buildWebTestIndex>,
 *   focused?: Map<string, string[]>,
 *   build?: Map<string, string[]>,
 *   forceFull?: boolean,
 * }} options
 * @returns {{ mode: "none" | "focused" | "full", tests: string[], build: boolean, reasons: string[], rules: Map<string, string> }}
 */
export function selectWebTests({
  changed,
  index,
  focused = new Map(),
  build = new Map(),
  forceFull = false,
}) {
  const rules = new Map();
  const reasons = [];
  const add = (test, rule) => {
    if (!index.testSet.has(test) || rules.has(test)) return;
    rules.set(test, rule);
  };
  const failClosed = (reason) => ({
    mode: "full",
    tests: [],
    build: false,
    reasons: [...reasons, reason],
    rules: new Map([["full-suite", reason]]),
  });

  const webChanges = changed.filter((path) => !WEB_DOC_FILE.test(path));
  if (!webChanges.length) return { mode: "none", tests: [], build: false, reasons, rules };
  if (forceFull) return failClosed("forced-full");
  if (webChanges.some((path) => WEB_INFRA_FILE.test(path))) return failClosed("web-infra-file");

  let needsBuild = false;
  let selectedSource = false;
  for (const path of webChanges) {
    const exists = existsSync(join(index.root, path));
    if (focused.has(path)) {
      for (const test of focused.get(path)) add(test, "explicit-map");
      if (build.has(path)) needsBuild = true;
      selectedSource ||= exists && WEB_SOURCE_FILE.test(path) && !WEB_TEST_FILE.test(path);
      continue;
    }
    // Deleted files are covered by the type check and the repository deletion guard.
    if (!exists) {
      reasons.push(`deleted:${path}`);
      continue;
    }
    if (WEB_TEST_FILE.test(path)) {
      add(path, "changed-test");
      continue;
    }
    if (path === "public-routes.ts") {
      for (const test of WEB_ROUTE_SMOKE_TESTS) add(test, "explicit-map");
      needsBuild = true;
      selectedSource = true;
      continue;
    }
    if (!WEB_SOURCE_FILE.test(path)) {
      reasons.push(`unsupported:${path}`);
      return failClosed("unsupported-input");
    }
    selectedSource = true;
    if (WEB_LOCALE_FILE.test(path)) {
      for (const test of WEB_I18N_TESTS) add(test, "i18n");
      for (const test of index.colocatedTests(path)) add(test, "i18n");
      continue;
    }
    const colocated = index.colocatedTests(path);
    if (colocated.length) {
      for (const test of colocated) add(test, "colocated");
      continue;
    }
    const importers = index.directTests.get(path);
    if (importers?.size) {
      for (const test of importers) add(test, "import");
      continue;
    }
    const directoryTests = index.ancestorDirTests(path);
    if (directoryTests.length && directoryTests.length <= MAX_DIRECTORY_TESTS) {
      for (const test of directoryTests) add(test, "directory");
      continue;
    }
    const tokenMatches = index.tokenTests(path);
    if (tokenMatches.length) {
      for (const test of tokenMatches) add(test, "token");
      continue;
    }
    reasons.push(`unclassified:${path}`);
    return failClosed("unclassified-source");
  }

  if (selectedSource) {
    for (const test of WEB_ROUTE_SMOKE_TESTS) add(test, "route-smoke");
    if (webChanges.some((path) => WEB_ROUTE_SOURCE_FILE.test(path))) {
      for (const test of WEB_DEV_LAB_TESTS) add(test, "route-smoke");
    }
  }

  const tests = [...rules.keys()].sort();
  if (tests.length > MAX_SELECTED_TESTS) return failClosed("selection-too-broad");
  return {
    mode: tests.length ? "focused" : "none",
    tests,
    build: needsBuild,
    reasons,
    rules,
  };
}
