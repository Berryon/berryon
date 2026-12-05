import assert from "node:assert/strict";
import test from "node:test";
import { checkCommands, discoverRuntimeTests, selectApiTests } from "./ci-check.mjs";
import { classifyChanges } from "./ci-scope.mjs";

test("web research wiring selects its existing contract and source persistence tests", () => {
  for (const [source, tests] of [
    ["tools", [{ path: "src/routes/agent/tool-registry.test.ts", project: "database" }]],
    [
      "assistant-action-segments",
      [
        { path: "src/routes/agent/web-fetch.test.ts", project: "unit" },
        { path: "src/routes/agent/web-search.test.ts", project: "unit" },
      ],
    ],
  ]) {
    assert.deepEqual(
      selectApiTests(
        [`apps/api/src/routes/agent/${source}.ts`],
        [...tests, { path: "src/routes/projects.test.ts", project: "database" }],
      ),
      tests,
    );
  }
});

test("browser image FAQ changes select route tests without full suites or database setup", () => {
  const files = [
    "apps/web/marketing/data/browser-image-tool-pages-core.ts",
    "apps/web/src/pages/public/image-resizer.test.tsx",
    "scripts/ci-check.mjs",
    "scripts/ci-check.test.mjs",
  ];
  const commands = checkCommands("pr", classifyChanges(files), files).map((args) => args.join(" "));
  assert.ok(
    commands.some(
      (command) =>
        command.includes("src/pages/public/image-resizer.test.tsx") &&
        command.includes("src/pages/public/webp-to-jpg.test.tsx"),
    ),
  );
  assert.ok(commands.every((command) => !/test:run|db:push:test/.test(command)));
});

test("Seedream thumbnail changes select both page SSR tests without a Web rebuild", () => {
  const files = ["apps/web/src/components/public/seedream-proof-thumbnail.tsx"];
  const commands = checkCommands("pr", classifyChanges(files), files);
  const tests = commands.find((args) => args.includes("--test-force-exit"));
  assert.ok(tests?.includes("src/pages/public/seedream-5-lite.test.tsx"));
  assert.ok(tests.includes("src/pages/public/seedream-5-pro.test.tsx"));
  assert.ok(commands.every((args) => !args.includes("test:run") && !args.includes("build:bundle")));
});

test("Web lint tool changes verify the Web corpus and rule fixtures", () => {
  const clipboardTest = "scripts/biome/clipboard.test.mjs";
  const webFile = "apps/web/src/components/ui/dialog.tsx";
  const ciFile = "scripts/ci-check.mjs";
  for (const [files, lintPaths] of [
    [["biome.json"], ["apps/web", "biome.json"]],
    [["scripts/biome/clipboard.grit"], ["apps/web", "biome.json"]],
    [[clipboardTest], ["apps/web", "biome.json", clipboardTest]],
    [
      ["biome.json", webFile, ciFile],
      ["apps/web", "biome.json", ciFile],
    ],
  ]) {
    const scope = classifyChanges(files);
    const commands = checkCommands("pr", scope, files);
    assert.deepEqual(
      commands.filter((args) => args[1] === "biome"),
      [["exec", "biome", "check", ...lintPaths]],
    );
    assert.ok(commands.some((args) => args.includes(clipboardTest) && args.includes("--test")));
    assert.ok(
      commands.every((args) => !args.includes("test:run") && !args.includes("db:push:test")),
    );
    assert.ok(checkCommands("full", scope, files).every((args) => !args.includes("biome")));
  }

  const webChanges = [webFile];
  const ordinary = checkCommands("pr", classifyChanges(webChanges), webChanges);
  assert.deepEqual(
    ordinary.filter((args) => args[1] === "biome"),
    [["exec", "biome", "check", webFile]],
  );
  assert.ok(ordinary.every((args) => !args.includes(clipboardTest)));
  const docs = ["apps/web/AGENTS.md"];
  assert.deepEqual(checkCommands("pr", classifyChanges(docs), docs), []);
});

test("public document and page sources select one Web artifact build", () => {
  const checker = "scripts/check-domain-artifacts.ts";
  const sources = [
    "src/root.tsx",
    "src/routes.ts",
    "src/catchall.tsx",
    "react-router.config.ts",
    "src/components/layout/public-header.tsx",
    "src/layouts/public-layout.tsx",
    "src/components/public/fixed-image-operation-page.tsx",
    "src/components/public/marketing-tool-page.tsx",
    "marketing/components/marketing/VideoIntentLander.tsx",
    "src/pages/public/blog-article.tsx",
    "src/pages/public/new-public-page.tsx",
  ].map((path) => `apps/web/${path}`);
  const plan = (files, mode = "pr") =>
    checkCommands(mode, classifyChanges(files), files).map((args) => args.join(" "));
  const build = "--filter @repo/web build:bundle";
  const artifacts = "check:domain-artifacts";
  const hosting = "--filter @repo/web exec node scripts/check-hosting.mjs";

  for (const files of [...[checker, ...sources].map((file) => [file]), [checker, ...sources]]) {
    const commands = plan(files);
    const typecheck = commands.indexOf("--filter @repo/web exec tsc --noEmit");
    assert.ok(typecheck >= 0 && typecheck < commands.indexOf(build));
    assert.deepEqual(
      commands.filter((command) => [build, artifacts, hosting].includes(command)),
      [build, artifacts],
    );
    assert.ok(plan(files, "full").every((command) => ![build, artifacts].includes(command)));
  }
  assert.deepEqual(classifyChanges([checker]).packages, ["apps/web"]);
  assert.ok(plan([checker]).every((command) => !/test:run|db:/.test(command)));
  assert.deepEqual(
    plan([checker, ...sources, "apps/web/Caddyfile"]).filter((command) =>
      [build, artifacts, hosting].includes(command),
    ),
    [build, artifacts, hosting],
  );
  for (const file of [
    "apps/web/src/pages/public/seedream-5-pro.test.tsx",
    "apps/web/src/components/ui/dialog.tsx",
    "apps/web/AGENTS.md",
  ]) {
    assert.ok(plan([file]).every((command) => ![build, artifacts].includes(command)));
  }
});

test("global dependency checks prepare the database before runtime integration suites", () => {
  for (const files of [
    ["pnpm-lock.yaml"],
    ["pnpm-workspace.yaml"],
    ["pnpm-lock.yaml", "apps/api/drizzle/0001_migration.sql"],
  ]) {
    const commands = checkCommands("pr", classifyChanges(files), files).map((args) =>
      args.join(" "),
    );
    const setup = commands.filter((command) => /db:(push|migrate):test/.test(command));
    assert.equal(setup.length, 1);
    const runtime = commands.indexOf("--filter @repo/generation-runtime test:run");
    assert.ok(runtime > commands.indexOf(setup[0]));
  }
});

test("Vitest discovery includes database integrations related to runtime HTTP changes", async () => {
  const tests = await discoverRuntimeTests([
    "apps/generation-runtime/src/adapters/apimart/http.ts",
  ]);
  assert.ok(tests.includes("src/outbox/recovery.integration.test.ts"));
  assert.ok(tests.includes("src/adapters/postgres/store.integration.test.ts"));
});

test("local check CLI includes working-tree files, pins pnpm and stops on the first failure", async () => {
  const { execFileSync, spawnSync } = await import("node:child_process");
  const { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const cwd = mkdtempSync(join(tmpdir(), "berryon-local-check-"));
  const localEnv = { ...process.env };
  delete localEnv.CI_BASE_SHA;
  try {
    const git = (...args) => execFileSync("git", args, { cwd, stdio: "pipe" });
    git("init", "-q");
    git("config", "user.name", "CI test");
    git("config", "user.email", "ci@example.invalid");
    writeFileSync(join(cwd, "README.md"), "base");
    const removedApiSource = join(cwd, "apps/api/src/removed.ts");
    mkdirSync(join(cwd, "apps/api/src"), { recursive: true });
    writeFileSync(removedApiSource, "export {}");
    git("add", ".");
    git("-c", "core.hooksPath=/dev/null", "commit", "-qm", "base");
    const output = join(cwd, ".git/plan-output");
    for (const [file, database] of [
      ["pnpm-lock.yaml", true],
      ["docs/note.md", false],
    ]) {
      mkdirSync(join(cwd, "docs"), { recursive: true });
      writeFileSync(join(cwd, file), "fixture");
      writeFileSync(output, "");
      const plan = spawnSync(
        process.execPath,
        [fileURLToPath(new URL("./ci-check.mjs", import.meta.url)), "plan", "--base", "HEAD"],
        {
          cwd,
          encoding: "utf8",
          timeout: 5000,
          env: { ...localEnv, CI: "", GITHUB_OUTPUT: output },
        },
      );
      assert.ifError(plan.error);
      assert.equal(plan.status, 0, plan.stderr);
      assert.equal(readFileSync(output, "utf8").trim(), `database=${database}`);
      rmSync(join(cwd, file));
    }
    rmSync(output);
    rmSync(removedApiSource);
    mkdirSync(join(cwd, "apps/web/src"), { recursive: true });
    writeFileSync(join(cwd, "apps/web/src/new.ts"), "new");
    const bin = join(cwd, "bin");
    mkdirSync(bin);
    writeFileSync(
      join(bin, "corepack"),
      '#!/bin/sh\nprintf "%s\\n" "$*" >> "$CI_TEST_LOG"\nexit "$CI_TEST_EXIT"\n',
      { mode: 0o755 },
    );
    const log = join(cwd, "commands");
    for (const [mode, exitCode] of [
      ["pr", 0],
      ["full", 17],
    ]) {
      writeFileSync(log, "");
      const result = spawnSync(
        process.execPath,
        [fileURLToPath(new URL("./ci-check.mjs", import.meta.url)), mode, "--base", "HEAD"],
        {
          cwd,
          encoding: "utf8",
          timeout: 5000,
          env: {
            ...localEnv,
            CI: "",
            PATH: `${bin}:${process.env.PATH}`,
            CI_TEST_LOG: log,
            CI_TEST_EXIT: String(exitCode),
          },
        },
      );
      assert.ifError(result.error);
      assert.equal(result.status, exitCode, result.stderr);
      const commands = readFileSync(log, "utf8").trim().split("\n");
      assert.ok(commands.every((line) => line.startsWith("pnpm@12.5.1 ")));
      if (mode === "full") assert.equal(commands[0], "pnpm@12.5.1 check:pnpm");
      else {
        assert.match(result.stdout, /"direct_packages":\[[^\]]*"apps\/api"/);
        assert.match(result.stdout, /API tests: 0/);
        assert.ok(!commands.some((line) => /build:bundle/.test(line)));
        assert.ok(commands.some((line) => /@repo\/web test:run/.test(line)));
      }
    }
    git("restore", "apps/api/src/removed.ts");
    writeFileSync(log, "");
    for (const [missingMode, missingBase] of [
      ["pr", "origin/main"],
      ["full", "origin/production"],
    ]) {
      const missing = spawnSync(
        process.execPath,
        [fileURLToPath(new URL("./ci-check.mjs", import.meta.url)), missingMode],
        {
          cwd,
          encoding: "utf8",
          timeout: 5000,
          env: {
            ...localEnv,
            CI: "",
            PATH: `${bin}:${process.env.PATH}`,
            CI_TEST_LOG: log,
            CI_TEST_EXIT: "0",
          },
        },
      );
      assert.equal(missing.status, 1, missing.stderr);
      assert.match(missing.stderr, new RegExp(`Unable to compare against ${missingBase}`));
    }
    // Stage tracked Web changes and ignore scaffolding: no database checks for a Web-only local edit.
    writeFileSync(join(cwd, ".git/info/exclude"), "bin/\ncommands\n");
    git("add", "apps/web/src/new.ts");
    writeFileSync(log, "");
    const result = spawnSync(
      process.execPath,
      [fileURLToPath(new URL("./ci-check.mjs", import.meta.url)), "pr", "--base", "HEAD"],
      {
        cwd,
        encoding: "utf8",
        timeout: 5000,
        env: {
          ...localEnv,
          CI: "",
          PATH: `${bin}:${process.env.PATH}`,
          CI_TEST_LOG: log,
          CI_TEST_EXIT: "0",
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(readFileSync(log, "utf8"), /test:prepare|@repo\/api/);
    git("-c", "core.hooksPath=/dev/null", "commit", "-qm", "source baseline");
    writeFileSync(join(cwd, "apps/web/src/App.tsx"), "changed route");
    writeFileSync(
      join(bin, "corepack"),
      '#!/bin/sh\nprintf "%s|%s\\n" "$*" "$NODE_ENV" >> "$CI_TEST_LOG"\n',
      { mode: 0o755 },
    );
    writeFileSync(log, "");
    const productionBuild = spawnSync(
      process.execPath,
      [fileURLToPath(new URL("./ci-check.mjs", import.meta.url)), "pr", "--base", "HEAD"],
      {
        cwd,
        encoding: "utf8",
        timeout: 5000,
        env: {
          ...localEnv,
          CI: "",
          NODE_ENV: "test",
          PATH: `${bin}:${process.env.PATH}`,
          CI_TEST_LOG: log,
        },
      },
    );
    assert.equal(productionBuild.status, 0, productionBuild.stderr);
    const environmentLog = readFileSync(log, "utf8").trim().split("\n");
    assert.ok(environmentLog.some((line) => line.endsWith("build:bundle|production")));
    assert.ok(
      environmentLog
        .filter((line) => !line.includes("build:bundle"))
        .every((line) => line.endsWith("|test")),
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("an unmapped API source warns and includes all related specs alongside mapped tests", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const specs = [
    { path: "src/routes/webhooks.test.ts", project: "database" },
    { path: "src/routes/sibling.test.ts", project: "database" },
  ];
  const selected = selectApiTests(
    ["apps/api/src/routes/stripe-webhook-processing.ts", "apps/api/src/routes/unmapped-handler.ts"],
    specs,
  );
  assert.deepEqual(selected, specs);
  assert.match(warn.mock.calls[0].arguments[0], /unmapped-handler.*all 2 related specs/);
  const commands = checkCommands(
    "pr",
    classifyChanges(["apps/api/src/routes/unmapped-handler.ts"]),
    [],
    { apiTests: selected },
  );
  assert.ok(commands.some((args) => args.includes("db:push:test")));
});
