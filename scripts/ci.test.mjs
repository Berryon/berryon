import assert from "node:assert/strict";
import test from "node:test";
import {
  apiTestPlan,
  classifyChanges,
  discoverWorkspace,
  runAllSlices,
  typecheckArgs,
} from "./ci.mjs";

const ossWorkspace = {
  rootScripts: {
    "check:pnpm": "node --import tsx scripts/check-pnpm-version.ts",
    "check:invariants": "tsx scripts/check-repo-invariants.ts",
    "check:cdn-image": "tsx scripts/check-cdn-image.ts",
    "check:shape-meta": "tsx scripts/check-shape-meta.ts",
    "check:ui-primitives": "tsx scripts/check-ui-primitives.ts",
  },
  packages: [
    {
      path: "packages/generation-core",
      dir: "generation-core",
      name: "@repo/generation-core",
      scripts: {},
      deps: {},
    },
    { path: "packages/shared", dir: "shared", name: "@repo/shared", scripts: {}, deps: {} },
    {
      path: "apps/api",
      dir: "api",
      name: "@repo/api",
      scripts: {},
      deps: { "@repo/shared": "workspace:*", "@repo/generation-core": "workspace:*" },
    },
    {
      path: "apps/web",
      dir: "web",
      name: "@repo/web",
      scripts: {},
      deps: { "@repo/shared": "workspace:*", "@repo/api": "workspace:*" },
    },
    {
      path: "apps/worker",
      dir: "worker",
      name: "@repo/worker",
      scripts: {},
      deps: { "@repo/shared": "workspace:*" },
    },
  ],
};
ossWorkspace.byPath = new Map(ossWorkspace.packages.map((p) => [p.path, p]));

const cloudWorkspace = {
  rootScripts: {
    ...ossWorkspace.rootScripts,
    "check:domain-config": "tsx scripts/check-domain-config.ts",
    "check:domain-artifacts": "tsx scripts/check-domain-artifacts.ts",
    "check:generation-runtime-boundary": "tsx scripts/check-generation-runtime-boundary.ts",
  },
  packages: [
    ...ossWorkspace.packages,
    {
      path: "apps/generation-runtime",
      dir: "generation-runtime",
      name: "@repo/generation-runtime",
      scripts: {},
      deps: { "@repo/generation-core": "workspace:*", "@repo/shared": "workspace:*" },
    },
  ],
};
cloudWorkspace.byPath = new Map(cloudWorkspace.packages.map((p) => [p.path, p]));

test("docs-only changes skip all execution slices", () => {
  const scope = classifyChanges(
    ["README.md", "docs/product.md", "apps/api/AGENTS.md", "LICENSE"],
    ossWorkspace,
  );
  assert.equal(scope.docs_only, true);
  assert.equal(scope.run_static, false);
  assert.equal(scope.run_api_db, false);
  assert.equal(scope.run_web, false);
});

test("documentation media and the sync anchor count as documentation", () => {
  const scope = classifyChanges(
    [".upstream-sync-sha", "docs/assets/oss/editor.webp", "docs/i18n/README.fr.md"],
    cloudWorkspace,
  );
  assert.equal(scope.docs_only, true);
  assert.equal(scope.global, false);
  assert.equal(classifyChanges(["docs/tool.mjs"], cloudWorkspace).global, true);
});

test("tool and container config runs static checks without package suites", () => {
  for (const file of [
    "knip.json",
    "knip.local.ts",
    "docker-compose.yml",
    ".env.selfhost.example",
  ]) {
    const scope = classifyChanges([file], cloudWorkspace);
    assert.deepEqual([scope.run_static, scope.global, scope.packages], [true, false, []], file);
  }
  for (const file of ["pnpm-lock.yaml", "package.json", "unknown.toml", "new-folder/file.ts"])
    assert.equal(classifyChanges([file], cloudWorkspace).global, true, file);
});

test("content edits skip browser interactions, canvas edits do not", () => {
  const rules = { webContent: [/^apps\/web\/src\/private\/templates\//], apiUnit: [] };
  const run = (file) => classifyChanges([file], cloudWorkspace, rules);
  for (const file of [
    "apps/web/src/site/data/pages.ts",
    "apps/web/src/pages/public/home.tsx",
    "apps/web/src/private/templates/new-year.ts",
  ]) {
    assert.equal(run(file).run_web, true, file);
    assert.equal(run(file).web_interactions, false, file);
  }
  assert.equal(run("apps/web/src/private/shell.tsx").web_interactions, true);
  const mixed = classifyChanges(
    ["apps/web/src/site/data/pages.ts", "apps/web/src/components/canvas/toolbar.tsx"],
    cloudWorkspace,
    rules,
  );
  assert.equal(mixed.web_interactions, true);
});

test("API suites run in full only for inputs that every test shares", () => {
  const plan = (files, rules) => {
    const scope = classifyChanges(files, cloudWorkspace, rules);
    const { database, unit } = apiTestPlan(files, scope);
    return [database, unit];
  };
  assert.deepEqual(plan(["apps/api/src/index.ts"]), [false, false]);
  assert.deepEqual(plan(["apps/api/src/test/desktop-worker.test.ts"]), [false, false]);
  assert.deepEqual(plan(["packages/shared/src/config/public-media-assets.json"]), [false, false]);
  assert.deepEqual(plan(["apps/api/unit-tests.json", "apps/api/src/index.ts"]), [false, true]);
  for (const file of [
    "packages/shared/src/config/model-registry.ts",
    "packages/generation-core/src/index.ts",
    "apps/api/vitest.config.ts",
    "apps/api/src/test/setup.ts",
    "apps/api/src/db/schema.ts",
    "apps/api/src/deleted-module.ts",
    "pnpm-lock.yaml",
  ])
    assert.deepEqual(plan([file]), [true, true], file);
  const rules = { webContent: [], apiUnit: [/^scripts\/audit\/.*\.json$/] };
  assert.equal(
    classifyChanges(["scripts/audit/base.json"], cloudWorkspace, rules).api_unit_full,
    true,
  );
});

test("an API change also selects its own test and the loader of a skill file", () => {
  const related = (file) =>
    apiTestPlan([file], classifyChanges([file], ossWorkspace)).related.map((path) =>
      path.split("/apps/api/src/").pop(),
    );
  assert.deepEqual(related("apps/api/src/middleware/auth-admin.ts"), [
    "middleware/auth-admin.ts",
    "middleware/auth-admin.test.ts",
  ]);
  assert.deepEqual(related("apps/api/src/routes/agent/deliverable-skills/poster-pack.skill.ts"), [
    "routes/agent/deliverable-skills/index.ts",
  ]);
});

test("web-only source edit runs static + web, skips api db", () => {
  const scope = classifyChanges(["apps/web/src/components/canvas/toolbar.tsx"], ossWorkspace);
  assert.equal(scope.docs_only, false);
  assert.equal(scope.run_static, true);
  assert.equal(scope.run_web, true);
  assert.equal(scope.run_api_db, false);
  assert.equal(scope.web_build, true);
  assert.equal(scope.web_interactions, true);
  assert.deepEqual(scope.packages, ["apps/web"]);
});

test("web public page edit triggers web_build", () => {
  const scope = classifyChanges(["apps/web/src/pages/public/home.tsx"], cloudWorkspace);
  assert.equal(scope.run_web, true);
  assert.equal(scope.web_build, true);
});

test("shared package edit propagates to all workspace dependents", () => {
  const scope = classifyChanges(["packages/shared/src/index.ts"], cloudWorkspace);
  assert.equal(scope.run_static, true);
  assert.equal(scope.run_api_db, true);
  assert.equal(scope.run_web, true);
  assert.deepEqual(scope.packages, [
    "packages/shared",
    "apps/api",
    "apps/web",
    "apps/worker",
    "apps/generation-runtime",
  ]);
});

test("api schema edit sets migrations=true and triggers api db", () => {
  const scope = classifyChanges(["apps/api/src/db/schema.ts"], ossWorkspace);
  assert.equal(scope.migrations, true);
  assert.equal(scope.run_api_db, true);
  assert.equal(scope.run_web, true);
});

test("CI workflow / script edit runs static only without full package suites", () => {
  const scope = classifyChanges(["scripts/ci.mjs", ".github/workflows/quality.yml"], ossWorkspace);
  assert.equal(scope.docs_only, false);
  assert.equal(scope.global, false);
  assert.equal(scope.run_static, true);
  assert.equal(scope.run_api_db, false);
  assert.equal(scope.run_web, false);
  assert.deepEqual(scope.packages, []);
});

test("discoverWorkspace dynamically loads current repository packages", () => {
  const ws = discoverWorkspace();
  assert.ok(ws.byPath.has("packages/shared"));
  assert.ok(ws.byPath.has("apps/api"));
  assert.ok(ws.byPath.has("apps/web"));
});

test("portal, shortcut, style and smoke changes run built browser interactions", () => {
  for (const file of [
    "src/components/ui/select.tsx",
    "src/hooks/use-keyboard-shortcuts.ts",
    "src/index.css",
    "scripts/interaction-fixtures.mjs",
  ]) {
    const scope = classifyChanges([`apps/web/${file}`], cloudWorkspace);
    assert.equal(scope.web_build, true, file);
    assert.equal(scope.web_interactions, true, file);
  }
  const tests = classifyChanges(["apps/web/src/lib/interaction-keys.test.ts"], ossWorkspace);
  assert.equal(tests.run_web, true);
  assert.equal(tests.web_interactions, false);
});

test("model launches and public content validation build the web app when present", () => {
  for (const file of [
    "packages/shared/src/config/model-registry.ts",
    "apps/web/scripts/postbuild.local.mjs",
    "apps/web/scripts/check-creator-galleries.mjs",
    "apps/web/marketing/data/creator-gallery-check.ts",
    "apps/web/marketing/data/changelog-entries/v1-new.ts",
    "apps/web/marketing/data/muse-video-2-films.ts",
    "apps/web/marketing/data/changelog.ts",
    "apps/web/src/lib/release-campaign.ts",
    "apps/web/src/site/data/model-routes.ts",
    "apps/web/src/components/layout/public-footer.tsx",
  ]) {
    for (const workspace of [ossWorkspace, cloudWorkspace]) {
      assert.equal(classifyChanges([file], workspace).web_build, true, file);
      const packages = workspace.packages.filter((pkg) => pkg.path !== "apps/web");
      assert.equal(
        classifyChanges([file], {
          ...workspace,
          packages,
          byPath: new Map(packages.map((pkg) => [pkg.path, pkg])),
        }).web_build,
        false,
        file,
      );
    }
  }
});

test("typechecks reuse Turbo results locally and always run from scratch in CI", () => {
  const local = typecheckArgs(["@repo/api", "@repo/web"], false);
  assert.ok(!local.includes("--force"));
  assert.deepEqual(local.slice(-2), ["--filter=@repo/api", "--filter=@repo/web"]);
  assert.ok(typecheckArgs(["@repo/api"], true).includes("--force"));
});

test("every TypeScript package exposes the shared typecheck task", () => {
  const { packages } = discoverWorkspace();
  for (const path of [
    "apps/api",
    "apps/desktop",
    "apps/web",
    "packages/shared",
    "packages/generation-core",
  ]) {
    assert.ok(packages.find((pkg) => pkg.path === path)?.scripts.typecheck, path);
  }
});

function recordSteps(failing) {
  const events = [];
  let running = 0;
  const step = (name) => async () => {
    events.push(`start ${name}`);
    running += 1;
    step.peak = Math.max(step.peak ?? 0, running);
    await new Promise((done) => setTimeout(done, 5));
    running -= 1;
    events.push(`end ${name}`);
    if (name === failing) throw new Error(`${name} failed`);
  };
  const names = [
    "staticChecks",
    "webBuild",
    "webTests",
    "unitTests",
    "databaseTests",
    "builtWebChecks",
  ];
  const steps = Object.fromEntries(names.map((name) => [name, step(name)]));
  return { events, steps, peak: () => step.peak };
}

const fullScope = { run_static: true, run_api_db: true, run_web: true, web_build: true };

test("the Web build overlaps typechecks and suites start only after both", async () => {
  const { events, steps, peak } = recordSteps();
  await runAllSlices(fullScope, steps);
  assert.deepEqual(events.slice(0, 2), ["start staticChecks", "start webBuild"]);
  const ready = Math.max(events.indexOf("end staticChecks"), events.indexOf("end webBuild"));
  for (const name of ["webTests", "unitTests", "databaseTests", "builtWebChecks"])
    assert.ok(events.indexOf(`start ${name}`) > ready, `${name} started early`);
  assert.ok(events.indexOf("start unitTests") > events.indexOf("end webTests"));
  assert.equal(peak(), 3);
});

test("a failed check or build starts no suite, and a failed suite still fails the run", async () => {
  for (const failing of ["staticChecks", "webBuild"]) {
    const { events, steps } = recordSteps(failing);
    await assert.rejects(runAllSlices(fullScope, steps), new RegExp(`${failing} failed`));
    assert.equal(events.filter((event) => event.startsWith("start")).length, 2);
  }
  for (const failing of ["webTests", "unitTests", "databaseTests", "builtWebChecks"])
    await assert.rejects(
      runAllSlices(fullScope, recordSteps(failing).steps),
      new RegExp(`${failing} failed`),
    );
});

test("only the slices in scope run", async () => {
  const { events, steps } = recordSteps();
  await runAllSlices(
    { run_static: true, run_api_db: true, run_web: false, web_build: false },
    steps,
  );
  assert.deepEqual(events.filter((event) => event.startsWith("start")).sort(), [
    "start databaseTests",
    "start staticChecks",
    "start unitTests",
  ]);
});
