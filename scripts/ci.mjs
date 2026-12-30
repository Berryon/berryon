#!/usr/bin/env node
/** biome-ignore-all lint/suspicious/noUndeclaredEnvVars: Direct CI/local verification runner. */
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { enterHeavyQueue } from "./heavy-queue.mjs";

const REPO_ROOT = resolve(import.meta.dirname, "..");

const DOC_ONLY_FILE =
  /^(?:docs\/.*\.(?:md|png|webp|jpe?g|gif|svg|avif|mp4|webm|pdf|csv)|\.upstream-sync-sha|(?:.*\/)?(?:AGENTS|CLAUDE|README|CHANGELOG|CONTRIBUTING|SECURITY)(?:\.[a-z-]+)?\.md|LICENSE[^/]*|CLA\.md|COMMERCIAL-LICENSE\.md|\.gitignore|\.editorconfig|\.(?:agents|claude|vscode)\/.*)$/;

const GLOBAL_INPUT_FILE =
  /^(?:package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.nvmrc|turbo\.json|tsconfig(?:\.[^/]+)?\.json|biome\.json)$/;

const NEUTRAL_FILE =
  /^(?:knip(?:\.local)?\.(?:json|ts)|\.env[^/]*\.example|docker-compose[^/]*\.ya?ml|\.dockerignore|docker\/.*|\.husky\/.*)$/;

const SELFHOST_FILE = /^(?:\.env\.selfhost\.example|docker-compose\.selfhost\.yml)$/;

const MEDIA_MANIFEST = /^packages\/shared\/src\/config\/public-media-assets\.json$/;

const API_UNIT_LIST = /^apps\/api\/(?:unit-tests|test-workspace\.local)\.json$/;

const WEB_CONTENT_FILE = /^apps\/web\/src\/(?:site|locales|pages\/public)\//;

const MIGRATION_FILE =
  /^apps\/api\/(?:drizzle\/|src\/db\/(?:schema(?:-[^/]+)?|migrate)\.ts$|src\/test\/push-schema\.ts$|drizzle\.config\.ts$)/;

const INTERACTION_INPUT =
  /^apps\/web\/(?:src\/(?!.*\.test\.tsx?$).+\.(?:tsx?|css)|scripts\/(?:check-interactions|interaction-fixtures)\.mjs|package\.json)$/;

const WEB_BUILD_INPUT =
  /^(?:packages\/shared\/src\/config\/model-registry\.ts|apps\/web\/(?:scripts\/(?:postbuild\.local|check-creator-galleries)\.mjs|marketing\/data\/(?!.*\.test\.tsx?$).+\.ts|marketing\/components\/marketing\/(?!.*\.test\.tsx?$).+\.tsx?|react-router\.config\.ts|vite\.config\.ts|public-routes\.ts|Caddyfile|public\/(?:_redirects|_headers|robots\.txt)|scripts\/(?:generate|check)-(?:hosting|sitemap)\.mjs|src\/(?:root|routes|catchall)\.tsx?|src\/lib\/(?:release-campaign|public-locale)\.ts|src\/site\/(?:data|lib)\/(?!.*\.test\.tsx?$).+\.tsx?|src\/components\/layout\/(?:public-header|public-footer)\.tsx|src\/layouts\/public-layout\.tsx|src\/components\/public\/(?:fixed-image-operation-page|marketing-tool-page)\.tsx|src\/pages\/public\/(?!.*\.test\.tsx$).+\.tsx)|scripts\/check-(?:domain-artifacts|public-generators)\.ts)$/;

const WEB_HOSTING_INPUT =
  /^apps\/web\/(?:Caddyfile|public\/_redirects|scripts\/(?:generate|check)-hosting\.mjs|src\/lib\/(?:hosting-config|app-route-config|routes)\.ts|src\/App\.tsx|public-routes\.ts)$/;

const DOMAIN_CONFIG_INPUT =
  /^(?:package\.json|apps\/api\/Dockerfile|apps\/web\/(?:Caddyfile|package\.json|public\/(?:robots\.txt|_headers|_redirects))|scripts\/(?:check-domain-config|cloudflare-redirect-worker)(?:\.test)?\.(?:ts|mjs|js)|scripts\/cloudflare-redirect-worker\.wrangler\.toml)$/;

const CI_SELF_FILE =
  /^(?:\.github\/workflows\/[^/]+\.ya?ml|scripts\/(?:ci(?:\.test)?\.mjs|ci-start-postgres\.sh|sync-upstream(?:\.test)?\.mjs|production-release(?:\.test)?\.mjs|publish-production(?:\.test)?\.(?:sh|mjs)|check-pr-deletions(?:\.test)?\.ts))$/;

const LINTABLE_EXT = /\.(?:[cm]?[jt]sx?|jsonc?|css|graphql|gql)$/;

export function loadScopeRules(root = REPO_ROOT) {
  const file = join(root, "scripts/ci-scope.local.json");
  const rules = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const compile = (key) => (rules[key] ?? []).map((pattern) => new RegExp(pattern));
  return { webContent: compile("webContent"), apiUnit: compile("apiUnit") };
}

/**
 * Dynamically discover workspace packages from apps/* and packages/*.
 * Works identically across OSS, Cloud, and any future package additions/removals.
 */
export function discoverWorkspace(root = REPO_ROOT) {
  const rootPkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const packages = [];
  for (const group of ["packages", "apps"]) {
    const dir = join(root, group);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      if (!entry.isDirectory()) continue;
      const pkgPath = `${group}/${entry.name}`;
      const manifestPath = join(root, pkgPath, "package.json");
      if (!existsSync(manifestPath)) continue;
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
      packages.push({
        path: pkgPath,
        dir: entry.name,
        name: manifest.name,
        scripts: manifest.scripts ?? {},
        deps: { ...manifest.dependencies, ...manifest.devDependencies },
      });
    }
  }
  return {
    rootScripts: rootPkg.scripts ?? {},
    packages,
    byPath: new Map(packages.map((pkg) => [pkg.path, pkg])),
  };
}

export function changedFiles(base, { local = false, strict = false, cwd = REPO_ROOT } = {}) {
  if (!base || /^0+$/.test(base)) {
    if (strict) throw new Error(`Unable to compare against ${base || "an empty base"}.`);
    return [];
  }
  try {
    const git = (args) =>
      execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const diff = git([
      "diff",
      "--name-only",
      "--no-renames",
      "-z",
      base,
      ...(local ? [] : ["HEAD"]),
    ]);
    const untracked = local ? git(["ls-files", "--others", "--exclude-standard", "-z"]) : "";
    return [...new Set(`${diff}${untracked}`.split("\0").filter(Boolean))].sort();
  } catch (error) {
    if (strict) throw new Error(`Unable to compare against ${base}.`, { cause: error });
    console.warn("Unable to determine changed files; falling back to full scope.");
    return [];
  }
}

export function classifyChanges(files, workspace = discoverWorkspace(), rules = loadScopeRules()) {
  const { packages, byPath } = workspace;
  const direct = new Set();
  const affected = new Set();
  let globalChange = files.length === 0;
  let docsOnly = files.length > 0;

  for (const file of files) {
    if (DOC_ONLY_FILE.test(file)) continue;
    docsOnly = false;

    if (WEB_BUILD_INPUT.test(file) && byPath.has("apps/web")) affected.add("apps/web");
    const pkg = packages.find((p) => file.startsWith(`${p.path}/`));
    if (pkg) {
      direct.add(pkg.path);
      affected.add(pkg.path);
    } else if (
      file.startsWith("scripts/biome/") ||
      file.startsWith("scripts/") ||
      CI_SELF_FILE.test(file) ||
      NEUTRAL_FILE.test(file)
    ) {
      // Script-only or workflow-only changes don't force full package test runs unless global.
    } else if (GLOBAL_INPUT_FILE.test(file) || !file.includes("/")) {
      globalChange = true;
    } else {
      globalChange = true;
    }
  }

  if (globalChange) {
    for (const pkg of packages) affected.add(pkg.path);
  }

  // Propagate through workspace dependencies (+ known implicit source/service bindings).
  for (let prev = -1; prev !== affected.size; ) {
    prev = affected.size;
    for (const pkg of packages) {
      if (affected.has(pkg.path)) continue;
      const depNames = new Set(
        Object.entries(pkg.deps)
          .filter(([, ver]) => typeof ver === "string" && ver.startsWith("workspace:"))
          .map(([name]) => name),
      );
      if (pkg.path === "apps/worker") depNames.add("@repo/api");
      for (const selectedPath of affected) {
        const selectedPkg = byPath.get(selectedPath);
        if (selectedPkg && depNames.has(selectedPkg.name)) {
          affected.add(pkg.path);
          break;
        }
      }
    }
  }

  const ordered = (set) => packages.map((p) => p.path).filter((path) => set.has(path));
  const affectedList = ordered(affected);
  const directList = ordered(direct);
  const migrations = files.some((file) => MIGRATION_FILE.test(file));
  const runStatic = !docsOnly;
  const runApiDb =
    !docsOnly &&
    (affected.has("apps/api") || affected.has("apps/generation-runtime") || migrations);
  const runWeb = !docsOnly && affected.has("apps/web");
  const interactions =
    runWeb &&
    (globalChange ||
      files.some(
        (file) =>
          INTERACTION_INPUT.test(file) &&
          !WEB_CONTENT_FILE.test(file) &&
          !rules.webContent.some((rule) => rule.test(file)),
      ));
  const webBuild =
    runWeb &&
    (interactions ||
      files.some((file) => WEB_BUILD_INPUT.test(file)) ||
      files.some((file) => WEB_HOSTING_INPUT.test(file)));
  const hostingCheck =
    webBuild &&
    existsSync(join(REPO_ROOT, "apps/web/scripts/check-hosting.mjs")) &&
    files.some((file) => WEB_HOSTING_INPUT.test(file));

  return {
    docs_only: docsOnly,
    global: globalChange,
    migrations,
    direct_packages: directList,
    packages: affectedList,
    run_static: runStatic,
    run_api_db: runApiDb,
    run_web: runWeb,
    api_unit_full:
      !docsOnly &&
      byPath.has("apps/api") &&
      files.some((file) => rules.apiUnit.some((rule) => rule.test(file))),
    web_build: webBuild,
    web_interactions: interactions,
    hosting_check: hostingCheck,
  };
}

function resolvePnpmCommand() {
  // Reuse active pnpm binary directly to avoid paying corepack shim startup on every subprocess.
  const execPath = process.env.npm_execpath;
  if (execPath && /(?:^|[\\/])pnpm(?:\.cjs|\.mjs)?$/.test(execPath)) {
    return { bin: process.execPath, prefix: [execPath] };
  }
  return { bin: "pnpm", prefix: [] };
}

function runCommand(label, args, { env = {}, cwd = REPO_ROOT } = {}) {
  const { bin, prefix } = resolvePnpmCommand();
  const started = Date.now();
  const cmdStr = `pnpm ${args.join(" ")}`;
  console.log(`\n▶ [${label}] ${cmdStr}`);
  return new Promise((resolvePromise, reject) => {
    const child = spawn(bin, [...prefix, ...args], {
      cwd,
      env: { ...process.env, ...env },
      stdio: "inherit",
    });
    child.on("error", reject);
    child.on("close", (code) => {
      const sec = ((Date.now() - started) / 1000).toFixed(1);
      if (code === 0) {
        console.log(`✓ [${label}] passed in ${sec}s`);
        resolvePromise();
      } else {
        reject(new Error(`[${label}] failed (exit ${code ?? 1}) after ${sec}s: ${cmdStr}`));
      }
    });
  });
}

async function runParallel(tasks) {
  const settled = await Promise.allSettled(tasks.map((fn) => fn()));
  const failures = settled.filter((item) => item.status === "rejected");
  if (failures.length) {
    throw new Error(failures.map((item) => item.reason.message).join("\n"));
  }
}

function isLintableFile(file, root = REPO_ROOT) {
  return (
    existsSync(join(root, file)) && LINTABLE_EXT.test(file) && !file.includes("/drizzle/meta/")
  );
}

export function isApiFullDbInput(file) {
  if (/\.test\.ts$/.test(file) || MEDIA_MANIFEST.test(file)) return false;
  return (
    GLOBAL_INPUT_FILE.test(file) ||
    MIGRATION_FILE.test(file) ||
    file.startsWith("packages/shared/") ||
    file.startsWith("packages/generation-core/") ||
    /^apps\/api\/(?:package\.json|vitest\.config\.ts|src\/test\/.+)$/.test(file)
  );
}

function mediaManifestConsumers() {
  return execFileSync(
    "git",
    ["grep", "-lz", "-e", "publicMediaAssets", "-e", "public-media-assets", "--", "apps/api/src"],
    { cwd: REPO_ROOT, encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean);
}

const SKILL_DIR = "apps/api/src/routes/agent/deliverable-skills";

function withImplicitApiInputs(file) {
  if (MEDIA_MANIFEST.test(file)) return mediaManifestConsumers();
  if (file.startsWith(`${SKILL_DIR}/`)) return [file, `${SKILL_DIR}/index.ts`];
  if (!file.startsWith("apps/api/") || !/(?<!\.test)\.ts$/.test(file)) return [file];
  return [file, file.replace(/\.ts$/, ".test.ts")];
}

export function apiTestPlan(files, scope) {
  const related = [...new Set(files.flatMap(withImplicitApiInputs))]
    .filter(
      (file) =>
        (file.startsWith("apps/api/") || file.startsWith("packages/")) &&
        existsSync(join(REPO_ROOT, file)),
    )
    .map((file) => join(REPO_ROOT, file));
  const removed = files.some(
    (file) =>
      file.startsWith("apps/api/") &&
      !/\.test\.ts$/.test(file) &&
      !existsSync(join(REPO_ROOT, file)),
  );
  const full =
    scope.global || removed || !related.length || files.some((file) => isApiFullDbInput(file));
  return {
    related,
    database: full,
    unit: full || scope.api_unit_full || files.some((file) => API_UNIT_LIST.test(file)),
  };
}

export function typecheckArgs(names, ci = Boolean(process.env.CI)) {
  return [
    "exec",
    "turbo",
    "run",
    "typecheck",
    "--continue=dependencies-successful",
    ...(ci ? ["--force"] : []),
    ...names.map((name) => `--filter=${name}`),
  ];
}

async function runFastChecks(files, scope, workspace, base) {
  const { rootScripts, byPath } = workspace;
  const hasRoot = (name) => Object.hasOwn(rootScripts, name);
  const fastTasks = [];

  // Stage 1: Biome lint + structural invariants + root tests + parallel typechecks
  const lintFiles = files.filter((file) => isLintableFile(file));
  if (files.includes("biome.json") || files.some((file) => file.startsWith("scripts/biome/"))) {
    const extra = lintFiles.filter(
      (file) => file !== "biome.json" && !file.startsWith("apps/web/"),
    );
    fastTasks.push(() =>
      runCommand("biome", ["exec", "biome", "check", "apps/web", "biome.json", ...extra]),
    );
    if (existsSync(join(REPO_ROOT, "scripts/biome/clipboard.test.mjs"))) {
      fastTasks.push(() =>
        runCommand("biome-plugin-test", [
          "exec",
          "node",
          "--test",
          "scripts/biome/clipboard.test.mjs",
        ]),
      );
    }
  } else if (lintFiles.length) {
    fastTasks.push(() => runCommand("biome", ["exec", "biome", "check", ...lintFiles]));
  }

  if (hasRoot("check:comments")) {
    fastTasks.push(() => runCommand("check:comments", ["check:comments", base]));
  }
  if (hasRoot("check:pnpm")) {
    fastTasks.push(() => runCommand("check:pnpm", ["check:pnpm"]));
  }
  if (
    hasRoot("check:invariants") &&
    files.some((file) => /^(?:apps\/|packages\/|scripts\/check-repo-invariants)/.test(file))
  ) {
    fastTasks.push(() => runCommand("check:invariants", ["check:invariants"]));
  }
  if (files.some((file) => file.startsWith("apps/web/src/"))) {
    if (hasRoot("check:cdn-image")) {
      fastTasks.push(() => runCommand("check:cdn-image", ["check:cdn-image"]));
    }
    if (hasRoot("check:shape-meta")) {
      fastTasks.push(() => runCommand("check:shape-meta", ["check:shape-meta"]));
    }
  }
  if (hasRoot("check:ui-primitives") && files.some((file) => file.startsWith("apps/web/"))) {
    fastTasks.push(() => runCommand("check:ui-primitives", ["check:ui-primitives"]));
  }
  if (
    hasRoot("check:generation-runtime-boundary") &&
    files.some((file) => file.startsWith("apps/generation-runtime/"))
  ) {
    fastTasks.push(() =>
      runCommand("check:generation-runtime-boundary", ["check:generation-runtime-boundary"]),
    );
  }
  if (hasRoot("check:domain-config") && files.some((file) => DOMAIN_CONFIG_INPUT.test(file))) {
    fastTasks.push(() => runCommand("check:domain-config", ["check:domain-config"]));
  }

  // Root script unit tests (run changed tests + companion tests for changed scripts)
  const rootMjsTests = new Set();
  const rootTsTests = new Set();
  for (const file of files) {
    if (!file.startsWith("scripts/") && !file.startsWith(".github/workflows/")) continue;
    if (existsSync(join(REPO_ROOT, file))) {
      if (file.endsWith(".test.mjs")) rootMjsTests.add(file);
      else if (file.endsWith(".test.ts")) rootTsTests.add(file);
    }
    if (file.startsWith("scripts/")) {
      const stem = file.replace(/\.(?:mjs|ts|js|sh)$/, "");
      for (const ext of [".test.mjs", ".test.ts"]) {
        const candidate = `${stem}${ext}`;
        if (existsSync(join(REPO_ROOT, candidate))) {
          if (ext === ".test.mjs") rootMjsTests.add(candidate);
          else rootTsTests.add(candidate);
        }
      }
    }
  }
  if (
    files.some((file) => SELFHOST_FILE.test(file)) &&
    existsSync(join(REPO_ROOT, "scripts/setup-selfhost.test.mjs"))
  ) {
    rootMjsTests.add("scripts/setup-selfhost.test.mjs");
  }
  if (
    files.some((file) => file === "scripts/ci.mjs" || file === ".github/workflows/quality.yml") &&
    existsSync(join(REPO_ROOT, "scripts/ci.test.mjs"))
  ) {
    rootMjsTests.add("scripts/ci.test.mjs");
  }
  if (rootMjsTests.size) {
    fastTasks.push(() =>
      runCommand("root-tests-mjs", ["exec", "node", "--test", ...[...rootMjsTests].sort()]),
    );
  }
  if (rootTsTests.size) {
    fastTasks.push(() =>
      runCommand("root-tests-ts", [
        "exec",
        "node",
        "--import",
        "tsx",
        "--test",
        ...[...rootTsTests].sort(),
      ]),
    );
  }

  // Turbo reuses unchanged results locally. CI always checks from scratch.
  const typechecked = scope.packages.filter((path) => byPath.get(path)?.scripts.typecheck);
  if (typechecked.length) {
    fastTasks.push(() =>
      runCommand("typecheck", typecheckArgs(typechecked.map((path) => byPath.get(path).name))),
    );
  }
  for (const pkgPath of scope.packages) {
    const pkg = byPath.get(pkgPath);
    if (!pkg || typechecked.includes(pkgPath)) continue;
    if (pkgPath === "apps/web") {
      fastTasks.push(async () => {
        await runCommand("web:typegen", ["--filter", pkg.name, "exec", "react-router", "typegen"]);
        await runParallel([
          () => runCommand("web:tsc", ["--filter", pkg.name, "exec", "tsc", "--noEmit"]),
          () =>
            runCommand("web:tsc-node", [
              "--filter",
              pkg.name,
              "exec",
              "tsc",
              "-p",
              "tsconfig.node.json",
            ]),
        ]);
      });
    } else if (pkgPath === "apps/generation-runtime") {
      fastTasks.push(() => runCommand(`${pkg.dir}:build`, ["--filter", pkg.name, "build"]));
    } else {
      fastTasks.push(() =>
        runCommand(`${pkg.dir}:tsc`, ["--filter", pkg.name, "exec", "tsc", "--noEmit"]),
      );
    }
  }
  if (
    files.some((file) => file.startsWith("scripts/monitoring/")) &&
    existsSync(join(REPO_ROOT, "scripts/monitoring/tsconfig.json"))
  ) {
    fastTasks.push(() =>
      runCommand("monitoring:tsc", ["exec", "tsc", "-p", "scripts/monitoring/tsconfig.json"]),
    );
  }

  await runParallel(fastTasks);
}

// Runs after the typechecks, so that latency-sensitive specs are not CPU-starved.
async function runUnitSuites(files, scope, workspace) {
  const { byPath } = workspace;
  const smallUnitTasks = [];
  let heavyUnitTask = null;

  for (const pkgPath of scope.packages) {
    const pkg = byPath.get(pkgPath);
    if (!pkg || pkgPath === "apps/web" || pkgPath === "apps/generation-runtime") continue;
    if (pkgPath === "apps/api") {
      const plan = apiTestPlan(files, scope);
      heavyUnitTask = () =>
        plan.unit
          ? runCommand("api:unit", [
              "--filter",
              pkg.name,
              "exec",
              "vitest",
              "run",
              "--project",
              "unit",
            ])
          : runCommand("api:unit-related", [
              "--filter",
              pkg.name,
              "exec",
              "vitest",
              "related",
              ...plan.related,
              "--run",
              "--project",
              "unit",
              "--passWithNoTests",
            ]);
      continue;
    }
    const pkgFiles = files
      .filter((file) => file.startsWith(`${pkgPath}/`) && existsSync(join(REPO_ROOT, file)))
      .map((file) => relative(pkgPath, file));
    const needsFull =
      scope.global ||
      pkgFiles.length === 0 ||
      pkgFiles.includes("package.json") ||
      pkgFiles.some((file) => basename(file).startsWith("vitest.config"));
    const runner = () => {
      if (needsFull) {
        const testScript = Object.hasOwn(pkg.scripts, "test:run") ? "test:run" : "test";
        return runCommand(`${pkg.dir}:test`, ["--filter", pkg.name, testScript]);
      }
      return runCommand(`${pkg.dir}:test`, [
        "--filter",
        pkg.name,
        "exec",
        "vitest",
        "related",
        ...pkgFiles,
        "--run",
        "--passWithNoTests",
      ]);
    };
    smallUnitTasks.push(runner);
  }

  if (!heavyUnitTask && scope.api_unit_full) {
    const { name } = byPath.get("apps/api");
    heavyUnitTask = () =>
      runCommand("api:unit", ["--filter", name, "exec", "vitest", "run", "--project", "unit"]);
  }

  if (smallUnitTasks.length) await runParallel(smallUnitTasks);
  if (heavyUnitTask) await heavyUnitTask();
}

async function runDatabaseSlice(files, scope, workspace, extraEnv = {}) {
  const { byPath } = workspace;
  const migrationEnv = {
    ...(scope.migrations ? { TEST_SCHEMA_MODE: "migrations" } : {}),
    ...extraEnv,
  };
  const shard = process.env.CI_SHARD ? ["--shard", process.env.CI_SHARD] : [];

  if (scope.migrations && byPath.has("apps/api")) {
    await runCommand("api:db-migrate-test", ["--filter", "@repo/api", "db:migrate:test"], {
      env: migrationEnv,
    });
  }

  const tasks = [];
  if (scope.packages.includes("apps/api") && byPath.has("apps/api")) {
    const plan = apiTestPlan(files, scope);
    if (plan.database) {
      tasks.push(() =>
        runCommand(
          "api:db-full",
          [
            "--filter",
            "@repo/api",
            "exec",
            "vitest",
            "run",
            "--project",
            "database",
            "--project",
            "rollback-database",
            "--project",
            "pglite",
            ...shard,
          ],
          { env: migrationEnv },
        ),
      );
    } else {
      tasks.push(() =>
        runCommand(
          "api:db-related",
          [
            "--filter",
            "@repo/api",
            "exec",
            "vitest",
            "related",
            ...plan.related,
            "--run",
            "--project",
            "database",
            "--project",
            "rollback-database",
            "--project",
            "pglite",
            "--passWithNoTests",
            ...shard,
          ],
          { env: migrationEnv },
        ),
      );
    }
  }

  if (scope.packages.includes("apps/generation-runtime") && byPath.has("apps/generation-runtime")) {
    const rtFiles = files
      .filter(
        (file) => file.startsWith("apps/generation-runtime/") && existsSync(join(REPO_ROOT, file)),
      )
      .map((file) => relative("apps/generation-runtime", file));
    const fullRt =
      scope.global ||
      rtFiles.length === 0 ||
      rtFiles.includes("package.json") ||
      rtFiles.includes("vitest.config.ts");
    tasks.push(() =>
      fullRt
        ? runCommand("runtime:test", ["--filter", "@repo/generation-runtime", "test:run"], {
            env: migrationEnv,
          })
        : runCommand(
            "runtime:test",
            [
              "--filter",
              "@repo/generation-runtime",
              "exec",
              "vitest",
              "related",
              ...rtFiles,
              "--run",
              "--passWithNoTests",
            ],
            { env: migrationEnv },
          ),
    );
  }

  // Run API DB and runtime tests sequentially so shared Postgres stays contention-free.
  for (const task of tasks) await task();
}

function runWebTests(files, scope, extraEnv = {}) {
  const related = scope.global ? [] : files.filter((file) => !DOC_ONLY_FILE.test(file));
  return runCommand(
    "web:test",
    ["--filter", "@repo/web", "test:run", ...(related.length ? ["--related", ...related] : [])],
    { env: extraEnv },
  );
}

function runWebBuild() {
  return runCommand("web:build", ["--filter", "@repo/web", "build:bundle"], {
    env: { NODE_ENV: "production" },
  });
}

async function runBuiltWebChecks(scope, workspace) {
  const { rootScripts } = workspace;
  const hasRoot = (name) => Object.hasOwn(rootScripts, name);
  const postBuild = [];
  if (scope.web_interactions) {
    postBuild.push(() =>
      runCommand("web:interactions", ["--filter", "@repo/web", "test:interactions"]),
    );
  }
  if (hasRoot("check:domain-artifacts")) {
    postBuild.push(() => runCommand("check:domain-artifacts", ["check:domain-artifacts"]));
  }
  if (scope.hosting_check) {
    postBuild.push(() =>
      runCommand("web:check-hosting", [
        "--filter",
        "@repo/web",
        "exec",
        "node",
        "scripts/check-hosting.mjs",
      ]),
    );
  }
  await runParallel(postBuild);
}

async function runWebSlice(files, scope, workspace) {
  const tasks = [() => runWebTests(files, scope)];
  if (scope.web_build) tasks.push(runWebBuild);
  await runParallel(tasks);
  if (scope.web_build) await runBuiltWebChecks(scope, workspace);
}

// At most two heavy suites run at once; built Web checks are a third, light lane.
export async function runAllSlices(scope, steps) {
  const first = [];
  if (scope.run_static) first.push(steps.staticChecks);
  if (scope.web_build) first.push(steps.webBuild);
  await runParallel(first);

  const lanes = [
    async () => {
      if (scope.run_web) await steps.webTests();
      if (scope.run_static) await steps.unitTests();
    },
  ];
  if (scope.run_api_db) lanes.push(steps.databaseTests);
  if (scope.web_build) lanes.push(steps.builtWebChecks);
  await runParallel(lanes);
}

async function runReleaseChecks(files, scope, workspace) {
  const { rootScripts, byPath } = workspace;
  const hasRoot = (name) => Object.hasOwn(rootScripts, name);
  const tasks = [];
  if (hasRoot("check:pnpm")) tasks.push(() => runCommand("check:pnpm", ["check:pnpm"]));
  if (hasRoot("check:domain-config") && files.some((file) => DOMAIN_CONFIG_INPUT.test(file))) {
    tasks.push(() => runCommand("check:domain-config", ["check:domain-config"]));
  }
  if (
    hasRoot("check:generation-runtime-boundary") &&
    files.some((file) => file.startsWith("apps/generation-runtime/"))
  ) {
    tasks.push(() =>
      runCommand("check:generation-runtime-boundary", ["check:generation-runtime-boundary"]),
    );
  }
  if (scope.migrations && byPath.has("apps/api")) {
    tasks.push(() =>
      runCommand("api:db-migrate-test", ["--filter", "@repo/api", "db:migrate:test"], {
        env: { TEST_SCHEMA_MODE: "migrations" },
      }),
    );
  }
  await runParallel(tasks);
}

function parseCli(argv) {
  const [command = "run", ...rest] = argv;
  let base;
  let slice = process.env.CI_SLICE || "all";
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === "--base") {
      base = rest[++i];
    } else if (rest[i] === "--slice") {
      slice = rest[++i];
    } else {
      throw new Error(`Unknown argument: ${rest[i]}`);
    }
  }
  return { command, base, slice };
}

async function main() {
  const { command, base: cliBase, slice } = parseCli(process.argv.slice(2));
  if (!["plan", "run", "release"].includes(command)) {
    throw new Error(
      `Usage: node scripts/ci.mjs plan|run|release [--slice all|static|checks|unit|database|web|web-tests|web-build] [--base REF]`,
    );
  }
  const defaultBase = command === "release" ? "origin/production" : "origin/main";
  const base = cliBase ?? process.env.CI_BASE_SHA ?? defaultBase;
  const workspace = discoverWorkspace();
  const files = changedFiles(base, { local: !process.env.CI, strict: command !== "plan" });
  const scope = classifyChanges(files, workspace);

  console.log(
    JSON.stringify({
      command,
      slice,
      base: base.slice(0, 12),
      changedCount: files.length,
      ...scope,
    }),
  );

  if (command === "plan") {
    if (process.env.GITHUB_OUTPUT) {
      for (const key of [
        "docs_only",
        "run_static",
        "run_api_db",
        "run_web",
        "web_build",
        "migrations",
      ]) {
        appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${scope[key]}\n`);
      }
      const runUnit =
        scope.api_unit_full ||
        scope.packages.some((pkg) => pkg !== "apps/web" && pkg !== "apps/generation-runtime");
      appendFileSync(process.env.GITHUB_OUTPUT, `run_unit=${runUnit}\n`);
      appendFileSync(process.env.GITHUB_OUTPUT, `packages=${JSON.stringify(scope.packages)}\n`);
    }
    return;
  }

  if (scope.docs_only) {
    console.log("Docs-only change detected; skipping build and test checks.");
    return;
  }

  await enterHeavyQueue(`ci.mjs ${command} (${slice})`);
  const started = Date.now();
  if (command === "release") {
    await runReleaseChecks(files, scope, workspace);
  } else if (slice === "static") {
    if (scope.run_static) {
      await runFastChecks(files, scope, workspace, base);
      await runUnitSuites(files, scope, workspace);
    }
  } else if (slice === "checks") {
    if (scope.run_static) await runFastChecks(files, scope, workspace, base);
  } else if (slice === "unit") {
    if (scope.run_static) await runUnitSuites(files, scope, workspace);
  } else if (slice === "web-tests") {
    if (scope.run_web) await runWebTests(files, scope);
  } else if (slice === "web-build") {
    if (scope.web_build) {
      await runWebBuild();
      await runBuiltWebChecks(scope, workspace);
    }
  } else if (slice === "database") {
    if (scope.run_api_db) await runDatabaseSlice(files, scope, workspace);
  } else if (slice === "web") {
    if (scope.run_web) await runWebSlice(files, scope, workspace);
  } else if (slice === "all") {
    const bothHeavy = scope.run_api_db && scope.run_web;
    await runAllSlices(scope, {
      staticChecks: () => runFastChecks(files, scope, workspace, base),
      webBuild: runWebBuild,
      webTests: () => runWebTests(files, scope, bothHeavy ? { WEB_TEST_CONCURRENCY: "4" } : {}),
      unitTests: () => runUnitSuites(files, scope, workspace),
      databaseTests: () =>
        runDatabaseSlice(files, scope, workspace, bothHeavy ? { API_TEST_WORKERS: "4" } : {}),
      builtWebChecks: () => runBuiltWebChecks(scope, workspace),
    });
  } else {
    throw new Error(`Unknown slice: ${slice}`);
  }

  console.log(
    `\n✓ CI ${command} (${slice}) completed in ${((Date.now() - started) / 1000).toFixed(1)}s`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`\n✖ ${error.message}`);
    process.exitCode = 1;
  });
}
