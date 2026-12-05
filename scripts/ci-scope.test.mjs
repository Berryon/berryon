import assert from "node:assert/strict";
import test from "node:test";
import { checkCommands, partitionApiInputs, selectApiTests } from "./ci-check.mjs";
import { classifyChanges, packagePaths } from "./ci-scope.mjs";

test("first-creation measurement selects focused behavior tests without full suites", () => {
  const sourceFiles = [
    "marketing/components/marketing/MarketingToolRunner.tsx",
    "marketing/lib/marketing-analytics.ts",
    "src/lib/first-purchase.ts",
    "src/stores/use-recharge-store.ts",
    "src/components/common/recharge-dialog.tsx",
  ].map((file) => `apps/web/${file}`);
  for (const files of [...sourceFiles.map((file) => [file]), sourceFiles]) {
    const commands = checkCommands("pr", classifyChanges(files), files).map((args) =>
      args.join(" "),
    );
    assert.ok(commands.some((command) => command.includes("--test-force-exit")));
    assert.ok(commands.includes("--filter @repo/web exec tsc --noEmit"));
    assert.doesNotMatch(commands.join("\n"), /test:run|db:|test:prepare/);
  }
  const combined = checkCommands("pr", classifyChanges(sourceFiles), sourceFiles).flat();
  for (const testFile of [
    "marketing/components/marketing/marketing-first-creation.test.ts",
    "marketing/components/marketing/marketing-auth-refresh.test.ts",
    "marketing/lib/marketing-analytics.test.ts",
    "src/lib/first-purchase.test.ts",
    "src/components/common/recharge-dialog.test.ts",
    "src/components/common/recharge-dialog-measurement.test.ts",
  ])
    assert.ok(combined.includes(testFile), testFile);
});

test("only known documentation paths skip heavy checks; unknown changes fail closed", () => {
  assert.deepEqual(classifyChanges(["docs/plans/plan.md", "apps/api/AGENTS.md", "README.md"]), {
    docs_only: true,
    direct_packages: [],
    migrations: false,
    packages: [],
  });
  for (const files of [
    [],
    ["apps/web/marketing/page.md"],
    ["docs/plan.md", "apps/api/src/index.ts"],
    ["package.json"],
    ["docs/example.ts"],
  ]) {
    assert.equal(classifyChanges(files).docs_only, false);
  }
  assert.equal(classifyChanges([]).migrations, false);
  for (const file of [
    "apps/api/drizzle/0001.sql",
    "apps/api/drizzle/meta/_journal.json",
    "apps/api/src/db/schema.ts",
    "apps/api/src/db/schema-generation-tasks.ts",
    "apps/api/src/db/schema-agent-runtime.ts",
    "apps/api/src/db/schema-media-uploads.ts",
    "apps/api/drizzle.config.ts",
    "apps/api/src/db/migrate.ts",
    "apps/api/src/test/push-schema.ts",
  ]) {
    assert.equal(classifyChanges([file]).migrations, true, file);
  }
  for (const file of [
    "apps/api/package.json",
    "apps/web/src/App.tsx",
    "pnpm-lock.yaml",
    ".github/workflows/quality.yml",
    "scripts/ci-scope.mjs",
  ]) {
    assert.equal(classifyChanges([file]).migrations, false, file);
  }
});
test("PR scope follows workspace consumers, but release scripts do not test every service", () => {
  assert.deepEqual(classifyChanges(["apps/web/src/page.tsx"]).packages, ["apps/web"]);
  assert.deepEqual(classifyChanges(["apps/generation-runtime/src/index.ts"]).packages, [
    "apps/generation-runtime",
  ]);
  assert.deepEqual(classifyChanges(["apps/api/src/index.ts"]).packages, [
    "apps/api",
    "apps/web",
    "apps/worker",
  ]);
  assert.deepEqual(classifyChanges(["apps/api/src/index.ts"]).direct_packages, ["apps/api"]);
  assert.deepEqual(classifyChanges(["apps/media-processor/src/image-processing.ts"]).packages, [
    "apps/media-processor",
    "apps/generation-runtime",
    "apps/api",
    "apps/web",
    "apps/worker",
  ]);
  assert.deepEqual(classifyChanges(["packages/generation-core/src/index.ts"]).packages, [
    "packages/generation-core",
    "apps/generation-runtime",
    "apps/api",
    "apps/web",
    "apps/worker",
  ]);
  for (const file of [
    "scripts/biome/clipboard.grit",
    "scripts/biome/clipboard.test.mjs",
    "scripts/production-release.mjs",
    "scripts/publish-production.test.mjs",
    "scripts/production-release-cors.test.mjs",
    "scripts/production-release-workflow.test.mjs",
    "scripts/ci-check.mjs",
    "scripts/web-test-selection.mjs",
    "scripts/web-test-selection.test.mjs",
    ".github/workflows/quality.yml",
    ".github/workflows/nightly-web.yml",
  ]) {
    const scope = classifyChanges([file]);
    assert.equal(scope.docs_only, false);
    assert.deepEqual(scope.packages, []);
  }
  for (const file of [
    "biome.json",
    "package.json",
    "pnpm-lock.yaml",
    "apps/new-service/index.ts",
    "scripts/unknown.ts",
  ]) {
    assert.deepEqual(classifyChanges([file]).packages, packagePaths);
  }
});
test("verification plans keep PRs related and releases deployment-only", () => {
  const scripts = classifyChanges(["scripts/production-release.mjs"]);
  const all = classifyChanges([]);
  for (const file of [
    "scripts/production-release-cors.test.mjs",
    "scripts/production-release-workflow.test.mjs",
  ]) {
    for (const mode of ["pr", "full"]) {
      const commands = checkCommands(mode, classifyChanges([file]), [file]);
      assert.ok(commands.some((args) => args.includes("scripts/publish-production.test.mjs")));
      assert.ok(!commands.some((args) => args.includes("--filter")));
    }
  }
  assert.deepEqual(checkCommands("pr", scripts, ["scripts/production-release.mjs"]), [
    ["check:pnpm"],
    ["exec", "biome", "check", "scripts/production-release.mjs"],
    ["exec", "node", "--test", "scripts/publish-production.test.mjs"],
  ]);
  assert.ok(
    checkCommands("pr", classifyChanges(["scripts/check-pnpm-version.ts"]), [
      "scripts/check-pnpm-version.ts",
    ]).some((args) => args.includes("scripts/check-pnpm-version.test.ts")),
  );
  const webFile = "apps/web/src/App.tsx";
  const web = checkCommands("pr", classifyChanges([webFile]), [webFile]).map((args) =>
    args.join(" "),
  );
  assert.ok(web.includes("--filter @repo/web exec tsc --noEmit"));
  assert.ok(web.some((command) => command.includes("src/App.test.ts")));
  assert.ok(!web.includes("--filter @repo/web test:run"));
  assert.ok(!web.some((cmd) => /test:prepare|db:/.test(cmd)));
  assert.ok(web.includes("--filter @repo/web build:bundle"));
  assert.ok(web.includes("--filter @repo/web exec node scripts/check-hosting.mjs"));
  const uploadFiles = [
    "lib/image-upload-file.ts",
    "lib/marketing-tool-client.ts",
    "components/canvas/chat-panel-composer.tsx",
  ].map((file) => `apps/web/src/${file}`);
  const upload = checkCommands("pr", classifyChanges(uploadFiles), uploadFiles).map((args) =>
    args.join(" "),
  );
  assert.ok(upload.includes("--filter @repo/web exec tsc --noEmit"));
  const uploadTests = upload.find((command) => command.includes("--test-force-exit")) ?? "";
  for (const name of ["image-upload-file", "marketing-tool-client", "reference-image-upload"])
    assert.ok(uploadTests.includes(`${name}.test.ts`));
  assert.doesNotMatch(upload.join("\n"), /test:run|db:|test:prepare|build:bundle|check-hosting/);
  const schemaFile = "apps/api/src/db/schema.ts";
  const api = checkCommands("pr", classifyChanges([schemaFile]), [schemaFile], {
    apiTests: [{ path: "src/health.test.ts", project: "database" }],
  }).map((args) => args.join(" "));
  assert.ok(api.includes("--filter @repo/api db:migrate:test"));
  assert.ok(
    api.includes("--filter @repo/api exec vitest run src/health.test.ts --passWithNoTests"),
  );
  assert.ok(!api.includes("test:prepare"), "migration setup is reused by its DB smoke");
  const apiSource = "apps/api/src/lib/generation-task-pricing.ts";
  const apiDb = checkCommands("pr", classifyChanges([apiSource]), [apiSource], {
    apiTests: [{ path: "src/lib/generation-task-pricing.test.ts", project: "database" }],
  }).map((args) => args.join(" "));
  assert.ok(
    apiDb.indexOf("--filter @repo/api db:push:test") <
      apiDb.findIndex((cmd) => cmd.includes("vitest run")),
  );
  const unitSetup = "apps/api/src/test/unit-setup.ts";
  const apiUnit = checkCommands("pr", classifyChanges([unitSetup]), [unitSetup]).map((args) =>
    args.join(" "),
  );
  assert.ok(apiUnit.includes("--filter @repo/api exec vitest run --project unit"));
  assert.ok(!apiUnit.some((cmd) => /db:push:test|src\/health\.test\.ts/.test(cmd)));
  const vitestConfig = "apps/api/vitest.config.ts";
  const bothProjects = checkCommands("pr", classifyChanges([vitestConfig]), [vitestConfig], {
    apiTests: [{ path: "src/health.test.ts", project: "database" }],
  }).map((args) => args.join(" "));
  assert.ok(bothProjects.includes("--filter @repo/api exec vitest run --project unit"));
  assert.ok(bothProjects.some((cmd) => cmd.includes("src/health.test.ts")));
  const global = checkCommands("pr", classifyChanges(["pnpm-lock.yaml"]), ["pnpm-lock.yaml"]).map(
    (args) => args.join(" "),
  );
  for (const command of [
    "--filter @repo/api exec vitest run --project unit",
    "--filter @repo/generation-core test:run",
    "--filter @repo/shared test:run",
    "--filter @repo/media-processor test:run",
    "--filter @repo/generation-runtime test:run",
    "--filter @repo/worker test",
    "--filter @repo/web test:run",
  ])
    assert.ok(global.includes(command), command);
  assert.deepEqual(checkCommands("full", scripts, ["scripts/production-release.mjs"]), [
    ["check:pnpm"],
    ["exec", "node", "--test", "scripts/publish-production.test.mjs"],
  ]);
  assert.deepEqual(checkCommands("full", classifyChanges([schemaFile]), [schemaFile]), [
    ["check:pnpm"],
    ["--filter", "@repo/api", "db:migrate:test"],
  ]);
  assert.throws(() => checkCommands("typo", all));
});
test("runtime integration selection prepares one database and preserves related test execution", () => {
  const runtimeSource = "apps/generation-runtime/src/adapters/apimart/http.ts";
  const apiSource = "apps/api/src/lib/provider-errors.ts";
  const integration = "src/outbox/recovery.integration.test.ts";
  const pure = "src/adapters/apimart/http.test.ts";
  const plan = (files, options = {}) =>
    checkCommands("pr", classifyChanges(files), files, options).map((args) => args.join(" "));
  const setup = "--filter @repo/api db:push:test";
  const related =
    "--filter @repo/generation-runtime exec vitest related src/adapters/apimart/http.ts --run --passWithNoTests";

  for (const [files, options, database] of [
    [[runtimeSource], { runtimeTests: [pure, integration] }, true],
    [[runtimeSource], { runtimeTests: [pure] }, false],
    [
      [runtimeSource, apiSource],
      {
        runtimeTests: [pure, integration],
        apiTests: [{ path: "src/lib/provider-errors.test.ts", project: "database" }],
      },
      true,
    ],
  ]) {
    const commands = plan(files, options);
    assert.equal(commands.filter((command) => command === setup).length, Number(database));
    assert.ok(commands.includes(related));
    if (database) assert.ok(commands.indexOf(setup) < commands.indexOf(related));
  }

  for (const file of [
    "apps/generation-runtime/package.json",
    "apps/generation-runtime/vitest.config.ts",
    "pnpm-lock.yaml",
  ]) {
    const commands = plan([file]);
    assert.equal(commands.filter((command) => command === setup).length, 1, file);
    assert.ok(
      commands.indexOf(setup) < commands.indexOf("--filter @repo/generation-runtime test:run"),
    );
  }
});
test("Web locale changes select the i18n specs instead of the full suite", () => {
  const webTests = (files) =>
    checkCommands("pr", classifyChanges(files), files).filter(
      (args) => args[1] === "@repo/web" && (args.includes("--test") || args.includes("test:run")),
    );
  const i18n = [
    "src/i18n/index.test.ts",
    "src/i18n/format.test.ts",
    "src/lib/api-i18n.test.ts",
    "src/lib/locale-preference.test.ts",
    "src/lib/public-locale.test.ts",
    "src/pages/login-translation.test.ts",
    "marketing/lib/i18n.test.ts",
    "marketing/data/localized-content.test.ts",
  ];
  const [locales] = webTests(["apps/web/src/locales/en/common.ts"]);
  assert.ok(!locales.includes("test:run"));
  for (const testFile of i18n) assert.ok(locales.includes(testFile), testFile);
  const [mixedLocales] = webTests([
    "apps/web/src/locales/en/common.ts",
    "apps/web/src/locales/en/canvas.ts",
  ]);
  assert.ok(!mixedLocales.includes("test:run"));
  const [withApi] = webTests(["apps/web/src/locales/en/common.ts", "apps/api/src/index.ts"]);
  assert.ok(!withApi.includes("test:run"));
  for (const file of ["apps/web/package.json", "apps/web/tsconfig.json", "package.json"])
    assert.deepEqual(
      webTests(["apps/web/src/locales/en/common.ts", file]).map((args) => args.join(" ")),
      ["--filter @repo/web test:run"],
      file,
    );
});
test("Web test-only changes run exact specs; config, assets and global inputs keep the full suite", () => {
  const changedTests = [
    "apps/web/src/lib/generation-task-canvas-meta.test.ts",
    "apps/web/src/pages/public/model-parity.test.tsx",
    "apps/web/marketing/data/home-tools.test.ts",
  ];
  const webTests = (files) =>
    checkCommands("pr", classifyChanges(files), files).filter(
      (args) => args[1] === "@repo/web" && (args.includes("--test") || args.includes("test:run")),
    );
  const exact = (files) => [
    [
      "--filter",
      "@repo/web",
      "exec",
      "node",
      "--import",
      "tsx",
      "--import=./scripts/css-stub-register.mjs",
      "--test",
      "--test-force-exit",
      ...files.map((file) => file.replace(/^apps\/web\//, "")).sort(),
    ],
  ];
  for (const files of [[changedTests[0]], changedTests])
    assert.deepEqual(webTests(files), exact(files));
  const [sourceSelection] = webTests([
    ...changedTests,
    "apps/web/src/lib/generation-task-canvas-meta.ts",
  ]);
  assert.ok(!sourceSelection.includes("test:run"));
  assert.ok(sourceSelection.includes("src/lib/generation-task-canvas-meta.test.ts"));
  assert.ok(sourceSelection.includes("src/App.test.ts"));
  for (const mixed of [
    "apps/web/package.json",
    "apps/web/tsconfig.json",
    "apps/web/public/robots.txt",
    "package.json",
    "pnpm-lock.yaml",
    ".nvmrc",
    "turbo.json",
  ])
    assert.deepEqual(
      webTests([...changedTests, mixed]),
      [["--filter", "@repo/web", "test:run"]],
      mixed,
    );
  assert.deepEqual(webTests(["apps/web/src/lib/removed-only-selector-fixture.test.ts"]), []);
});
test("review presence changes select sharing regressions and the route smoke set", () => {
  const files = [
    "apps/web/src/components/review/review-presence.tsx",
    "apps/web/src/hooks/use-project-review.ts",
    "apps/web/src/locales/en/review.ts",
  ];
  const webTests = (inputs) =>
    checkCommands("pr", classifyChanges(inputs), inputs).filter(
      (args) => args[1] === "@repo/web" && (args.includes("--test") || args.includes("test:run")),
    );
  const [selection] = webTests(files);
  for (const testFile of [
    "src/lib/review-presence-people.test.ts",
    "src/lib/review-cursor.test.ts",
    "src/lib/review-sync-state.test.ts",
    "src/lib/review-geometry.test.ts",
    "src/lib/review-anchors.test.ts",
    "src/components/review/review-document.test.ts",
    "src/App.test.ts",
  ])
    assert.ok(selection.includes(testFile), testFile);
  assert.ok(!selection.includes("test:run"));
  assert.deepEqual(webTests([...files, "apps/web/vite.config.ts"]), [
    ["--filter", "@repo/web", "test:run"],
  ]);
});
test("Caddy and hosting build changes run hosting regressions and keep the build order", () => {
  const caddy = "apps/web/Caddyfile";
  const hosting = "apps/web/src/lib/hosting-redirects.test.ts";
  const webTests = (files) =>
    checkCommands("pr", classifyChanges(files), files).filter(
      (args) => args[1] === "@repo/web" && (args.includes("--test") || args.includes("test:run")),
    );
  for (const files of [
    [caddy],
    [caddy, hosting],
    ["apps/web/public/_redirects"],
    ["apps/web/scripts/generate-hosting.mjs"],
    ["apps/web/scripts/check-hosting.mjs"],
  ]) {
    const [selection] = webTests(files);
    assert.ok(selection.includes("src/lib/hosting-redirects.test.ts"), files.join(","));
    const commands = checkCommands("pr", classifyChanges(files), files).map((args) =>
      args.join(" "),
    );
    const build = commands.indexOf("--filter @repo/web build:bundle");
    const smoke = commands.indexOf("--filter @repo/web exec node scripts/check-hosting.mjs");
    assert.ok(build > commands.indexOf("--filter @repo/web exec tsc --noEmit"));
    assert.ok(smoke > build);
  }
  const [sourceSelection] = webTests(["apps/web/src/lib/hosting-config.ts"]);
  for (const testFile of [
    "src/lib/hosting-redirects.test.ts",
    "src/App.test.ts",
    "src/lib/app-route-config.test.ts",
    "src/lib/routes.test.ts",
  ])
    assert.ok(sourceSelection.includes(testFile), testFile);
  assert.equal(new Set(sourceSelection).size, sourceSelection.length);
  assert.ok(
    !checkCommands("pr", classifyChanges([hosting]), [hosting]).some((args) =>
      args.includes("build:bundle"),
    ),
    "test-only changes do not rebuild hosting",
  );
  for (const mixed of ["apps/web/tsconfig.json", "pnpm-lock.yaml"])
    assert.deepEqual(webTests([caddy, mixed]), [["--filter", "@repo/web", "test:run"]], mixed);
});

test("shared App routing changes select layout, dev, path and hosting regressions", () => {
  for (const file of ["src/App.tsx", "src/lib/app-route-config.ts", "src/lib/routes.ts"]) {
    const files = [`apps/web/${file}`, "apps/web/Caddyfile"];
    const commands = checkCommands("pr", classifyChanges(files), files);
    const tests = commands.find((args) => args.includes("src/App.test.ts"));
    assert.ok(tests);
    for (const required of [
      "src/lib/app-route-config.test.ts",
      "src/lib/routes.test.ts",
      "src/lib/hosting-redirects.test.ts",
      "src/pages/dev/agent-panel-lab.test.ts",
      "src/pages/dev/decompose-lab.test.ts",
      "src/pages/dev/layer-agent-lab.test.ts",
      "src/pages/dev/edit-text-lab.test.ts",
    ])
      assert.ok(tests.includes(required), `${file}: ${required}`);
    assert.equal(new Set(tests).size, tests.length);
    assert.ok(!commands.some((args) => args.includes("test:run")));
  }
});
test("asset publisher changes run their Node tests in PR and release plans without database setup", () => {
  for (const file of [
    "apps/api/scripts/publish-web-assets.ts",
    "apps/api/scripts/publish-web-assets.test.ts",
    "apps/api/src/lib/r2.ts",
  ]) {
    for (const mode of ["pr", "full"]) {
      const commands = checkCommands(mode, classifyChanges([file]), [file]).map((args) =>
        args.join(" "),
      );
      assert.ok(
        commands.includes(
          "--filter @repo/api exec node --import tsx --test --test-force-exit scripts/publish-web-assets.test.ts",
        ),
        `${mode}: ${file}`,
      );
      assert.ok(!commands.some((command) => /db:|test:prepare|vitest run/.test(command)));
    }
  }
});
test("edge Worker changes run focused CORS tests and domain configuration checks", () => {
  for (const file of [
    "scripts/cloudflare-redirect-worker.js",
    "scripts/cloudflare-redirect-worker.test.mjs",
    "scripts/cloudflare-redirect-worker.wrangler.toml",
  ]) {
    for (const mode of ["pr", "full"]) {
      const commands = checkCommands(mode, classifyChanges([file]), [file]).map((args) =>
        args.join(" "),
      );
      assert.ok(commands.includes("check:domain-config"), `${mode}: ${file}`);
      assert.ok(
        commands.includes(
          "exec node --test scripts/cloudflare-redirect-worker.test.mjs scripts/publish-production.test.mjs",
        ),
        `${mode}: ${file}`,
      );
      assert.ok(!commands.some((command) => /db:|test:prepare|build:bundle/.test(command)));
    }
  }
});
test("API tests keep changed or colocated database specs plus related unit specs", () => {
  const specifications = [
    { path: "src/routes/z-database.test.ts", project: "database" },
    { path: "src/lib/generation-task-pricing.expand.test.ts", project: "database" },
    { path: "src/lib/generation-task-pricing.test.ts", project: "unit" },
    { path: "src/lib/changed.test.ts", project: "database" },
    ...Array.from({ length: 20 }, (_, index) => ({
      path: `src/lib/unit-${String(index).padStart(2, "0")}.test.ts`,
      project: "unit",
    })),
  ];
  const selected = selectApiTests(
    ["apps/api/src/lib/generation-task-pricing.ts", "apps/api/src/lib/changed.test.ts"],
    specifications,
  );
  assert.equal(selected.length, 23);
  assert.equal(selected[0].path, "src/lib/changed.test.ts");
  assert.deepEqual(
    selected.slice(1, 3).map((test) => test.path),
    ["src/lib/generation-task-pricing.expand.test.ts", "src/lib/generation-task-pricing.test.ts"],
  );
  assert.ok(selected.slice(3).every((test) => test.project === "unit"));
  assert.ok(!selected.some((test) => test.path === "src/routes/z-database.test.ts"));
  assert.deepEqual(
    selectApiTests(
      ["apps/api/src/lib/referral-attribution.ts"],
      [{ path: "src/lib/__tests__/referral-attribution.test.ts", project: "database" }],
    ),
    [{ path: "src/lib/__tests__/referral-attribution.test.ts", project: "database" }],
  );
  assert.deepEqual(
    selectApiTests(
      ["apps/api/src/routes/stripe-webhook-processing.ts"],
      [
        { path: "src/auth-impersonation.integration.test.ts", project: "database" },
        { path: "src/routes/webhooks.test.ts", project: "database" },
        { path: "src/routes/stripe-webhook-recovery.test.ts", project: "database" },
      ],
    ),
    [
      { path: "src/routes/stripe-webhook-recovery.test.ts", project: "database" },
      { path: "src/routes/webhooks.test.ts", project: "database" },
    ],
  );
  assert.deepEqual(
    selectApiTests(
      ["apps/api/src/lib/generation-task-resubmission.ts"],
      [{ path: "src/lib/generation-video-validation.test.ts", project: "unit" }],
    ),
    [{ path: "src/lib/generation-video-validation.test.ts", project: "unit" }],
  );
  assert.deepEqual(
    selectApiTests(
      [
        "apps/api/scripts/generate-marketing-assets.ts",
        "apps/api/src/routes/marketing-tools/internal-prompts.ts",
      ],
      [{ path: "src/routes/marketing-tools/internal-prompts.test.ts", project: "unit" }],
    ),
    [{ path: "src/routes/marketing-tools/internal-prompts.test.ts", project: "unit" }],
  );
  assert.deepEqual(
    selectApiTests(
      ["apps/api/src/lib/agent-model/mastra-model.ts"],
      [
        { path: "src/routes/agent/mastra-model.test.ts", project: "database" },
        { path: "src/lib/deepseek-prompt-moderation.test.ts", project: "unit" },
        { path: "src/routes/unrelated.test.ts", project: "database" },
      ],
    ),
    [
      { path: "src/lib/deepseek-prompt-moderation.test.ts", project: "unit" },
      { path: "src/routes/agent/mastra-model.test.ts", project: "database" },
    ],
  );
  assert.deepEqual(
    partitionApiInputs([
      "apps/api/src/db/schema-generation-tasks.ts",
      "apps/api/src/lib/generation-task-finalization.ts",
      "apps/api/src/routes/webhooks.test.ts",
    ]),
    {
      related: [
        "apps/api/src/lib/generation-task-finalization.ts",
        "apps/api/src/routes/webhooks.test.ts",
      ],
      seed: [{ path: "src/health.test.ts", project: "database" }],
    },
  );
  assert.deepEqual(
    partitionApiInputs([
      "apps/api/package.json",
      "apps/api/src/lib/generation-task-finalization.ts",
    ]),
    { related: ["apps/api/src/lib/generation-task-finalization.ts"], seed: [] },
  );
  assert.deepEqual(selectApiTests(["apps/api/src/test/setup.ts"], specifications), [
    { path: "src/health.test.ts", project: "database" },
  ]);
});
test("canvas access selects its regression and migrations retain changed specs", () => {
  const projectTest = { path: "src/routes/projects.test.ts", project: "database" };
  assert.deepEqual(
    selectApiTests(
      ["apps/api/src/routes/ai-images/helpers.ts"],
      [projectTest, { path: "src/routes/unrelated.test.ts", project: "database" }],
    ),
    [projectTest],
  );
  const changedTest = "apps/api/src/db/project-image-index.test.ts";
  const { related, seed } = partitionApiInputs([
    "apps/api/src/db/schema.ts",
    "apps/api/drizzle/0043_ai_images_project_created_index.sql",
    changedTest,
  ]);
  assert.deepEqual(related, [changedTest]);
  assert.deepEqual(seed, [{ path: "src/health.test.ts", project: "database" }]);
  const indexTest = { path: "src/db/project-image-index.test.ts", project: "database" };
  assert.deepEqual(selectApiTests(related, [indexTest, projectTest]), [indexTest]);
});
test("image context eval inputs use dedicated deterministic and type checks outside database discovery", () => {
  const evalInputs = [
    "apps/api/scripts/agent-image-context-eval-fixtures.ts",
    "apps/api/scripts/agent-image-context-eval.config.ts",
    "apps/api/src/routes/agent/agent-image-context-eval.test.ts",
  ];
  const source = "apps/api/src/routes/agent/image-inspection.ts";
  const changedTest = "apps/api/src/routes/agent/image-inspection.test.ts";
  assert.deepEqual(partitionApiInputs(evalInputs), { related: [], seed: [] });
  assert.deepEqual(partitionApiInputs([...evalInputs, source, changedTest]), {
    related: [source, changedTest],
    seed: [],
  });
  assert.deepEqual(partitionApiInputs([...evalInputs, "apps/api/vitest.config.ts"]), {
    related: [],
    seed: [{ path: "src/health.test.ts", project: "database" }],
  });
  const deterministic = [
    "--filter",
    "@repo/api",
    "exec",
    "vitest",
    "run",
    "--config",
    "scripts/agent-image-context-eval.config.ts",
    "--testNamePattern",
    "image context eval boundary",
  ];
  for (const files of [...evalInputs, "apps/api/tsconfig.agent-eval.json"].map((file) => [file])) {
    const commands = checkCommands("pr", classifyChanges(files), files);
    assert.deepEqual(
      commands.filter((args) => args.includes("vitest")),
      [deterministic],
    );
    assert.ok(
      commands.some((args) => args.join(" ") === "--filter @repo/api agent:eval:typecheck"),
    );
    assert.ok(!commands.some((args) => args.some((arg) => /db:|test:prepare/.test(arg))));
  }
  const unrelated = checkCommands("pr", classifyChanges([source]), [source]);
  assert.ok(!unrelated.some((args) => args.includes("agent:eval:typecheck")));
  assert.ok(!unrelated.some((args) => args.includes("scripts/agent-image-context-eval.config.ts")));
});
test("credit allowance selects its daily expiry and refund regressions", () => {
  const specifications = [
    "src/lib/__tests__/ensure-daily-granted.test.ts",
    "src/lib/__tests__/reserve-refund-credits.test.ts",
  ].map((path) => ({ path, project: "database" }));
  assert.deepEqual(
    selectApiTests(["apps/api/src/lib/credit-allowance-service.ts"], specifications),
    specifications,
  );
});
test("image reference helpers select directly relevant specs", () => {
  const mappings = [
    [
      "src/routes/agent/image-reference-sizing.ts",
      [
        "src/routes/agent/image-inspection.test.ts",
        "src/routes/agent/tool-handlers-reference-sizing.test.ts",
      ],
    ],
    [
      "src/routes/agent/prompt-task-guidance.ts",
      ["src/routes/agent/prompt-reference-facts.test.ts"],
    ],
    [
      "src/routes/agent/model-request.ts",
      ["src/routes/agent/prompt-reference-facts.test.ts", "src/routes/agent/prompt.test.ts"],
    ],
    [
      "src/routes/agent/prompt-messages.ts",
      ["src/routes/agent/prompt-reference-facts.test.ts", "src/routes/agent/prompt.test.ts"],
    ],
    ["src/routes/agent/tool-definitions.ts", ["src/routes/agent/tool-registry.test.ts"]],
    ["src/routes/agent/tool-registry-models.ts", ["src/routes/agent/tool-registry.test.ts"]],
    ["src/routes/agent/tool-execution.ts", ["src/routes/agent/emit-action.test.ts"]],
  ];
  const specifications = [...new Set(mappings.flatMap(([, tests]) => tests))].map((path) => ({
    path,
    project: "database",
  }));
  specifications.push({ path: "src/routes/agent/unrelated.test.ts", project: "database" });
  for (const [source, tests] of mappings) {
    assert.deepEqual(
      selectApiTests([`apps/api/${source}`], specifications),
      tests.map((path) => ({ path, project: "database" })),
    );
  }
});
test("Quality uses one bounded PR runner and skips documentation before install", async () => {
  const { readFileSync } = await import("node:fs");
  const workflow = readFileSync(
    new URL("../.github/workflows/quality.yml", import.meta.url),
    "utf8",
  );
  assert.match(
    workflow,
    /types: \[opened, synchronize, reopened, ready_for_review, converted_to_draft, closed\]/,
  );
  assert.doesNotMatch(workflow, /push:/);
  assert.match(workflow, /github.event.pull_request.number/);
  assert.match(workflow, /cancel-in-progress: true/);
  assert.match(
    workflow,
    /github.event.pull_request.state == 'open' && !github.event.pull_request.draft/,
  );
  assert.match(workflow, /quality-gate:/);
  assert.match(workflow, /timeout-minutes: 30/);
  assert.match(workflow, /steps.scope.outputs.docs_only != 'true'/);
  assert.match(workflow, /node scripts\/ci-check\.mjs plan/);
  assert.match(workflow, /node scripts\/ci-check\.mjs pr/);
  assert.match(workflow, /steps.test-plan.outputs.database == 'true'/);
  assert.match(workflow, /CI_FORCE_FULL_WEB/);
  assert.match(workflow, /ci:full/);
  assert.doesNotMatch(
    workflow,
    /pnpm@12.5.1 quality|check:release|pull_request_target|actions: write|needs\.changes/,
  );
  assert.equal(
    (
      workflow.match(
        /runs-on: \$\{\{ fromJSON\(vars\.CI_RUNNER_LABELS \|\| '\["self-hosted", "berryon-ci"\]'\) \}\}/g,
      ) ?? []
    ).length,
    1,
  );
  assert.match(
    workflow,
    /cache: \$\{\{ runner\.environment == 'github-hosted' && 'pnpm' \|\| '' \}\}/,
  );
  assert.match(workflow, /POSTGRES_PORT: auto/);
  assert.match(workflow, /if: always\(\) && steps\.test-plan\.outputs\.database == 'true'/);
});
test("label changes refresh the required lightweight deletion guard", async () => {
  const { readFileSync } = await import("node:fs");
  const workflow = readFileSync(
    new URL("../.github/workflows/visual-evidence.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /types: \[[^\]]*synchronize[^\]]*labeled, unlabeled\]/);
  assert.match(workflow, /visual-evidence:/);
  assert.match(workflow, /git merge-base "\$BASE_SHA" HEAD/);
  assert.match(workflow, /node scripts\/check-pr-deletions\.ts/);
  assert.doesNotMatch(workflow, /install --frozen-lockfile|ci-check\.mjs pr/);
});
test("the nightly Web backstop runs the full suite with pinned actions", async () => {
  const { readFileSync } = await import("node:fs");
  const workflow = readFileSync(
    new URL("../.github/workflows/nightly-web.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /schedule:\n {4}- cron: /);
  assert.match(workflow, /--filter @repo\/web test:run/);
  assert.doesNotMatch(workflow, /continue-on-error|pull_request/);
  for (const match of workflow.matchAll(/uses: ([^@\s]+)@([^\s]+)/g))
    assert.match(match[2], /^[0-9a-f]{40}$/, `${match[1]} must be pinned to a commit SHA`);
});
test("git diff keeps deleted code in scope and missing history runs all checks", async () => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } = await import(
    "node:fs"
  );
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const cwd = mkdtempSync(join(tmpdir(), "berryon-ci-scope-"));
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const output = join(cwd, "output");
  const run = (base) => {
    writeFileSync(output, "");
    execFileSync(process.execPath, [fileURLToPath(new URL("./ci-scope.mjs", import.meta.url))], {
      cwd,
      env: { ...process.env, CI_BASE_SHA: base, GITHUB_OUTPUT: output },
      stdio: "pipe",
    });
    return readFileSync(output, "utf8");
  };
  try {
    git("init");
    git("config", "user.name", "CI test");
    git("config", "user.email", "ci@example.invalid");
    writeFileSync(join(cwd, "code.ts"), "export const value = 1;\n");
    git("add", ".");
    git("-c", "core.hooksPath=/dev/null", "commit", "-m", "base");
    const base = git("rev-parse", "HEAD");
    mkdirSync(join(cwd, "docs"));
    renameSync(join(cwd, "code.ts"), join(cwd, "docs/note.md"));
    git("add", "-A");
    git("-c", "core.hooksPath=/dev/null", "commit", "-m", "rename");
    assert.match(run(base), /docs_only=false/);
    for (const base of ["0".repeat(40), "f".repeat(40)]) {
      const result = run(base);
      assert.match(result, /docs_only=false/);
      assert.match(result, /migrations=false/);
      assert.ok(result.includes(`packages=${JSON.stringify(packagePaths)}`));
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
