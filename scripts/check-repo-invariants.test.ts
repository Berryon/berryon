import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  addedFilesSinceBase,
  checkAllRepoInvariants,
  checkCanvasPersistentChromeRoles,
  checkDrizzleJournalParity,
  checkDrizzleTimestamps,
  checkGenerationCorePurity,
  checkHonoAppTypeChain,
  checkMarketingTokenScope,
  checkMediaProcessorImageBoundary,
  checkMenuHandoffs,
  checkNewSourcesHaveFocusedTests,
  checkNoJsonRepair,
  checkNoSpinnerWithShimmer,
  checkNoVertexAi,
  checkPaywallErrorStatus,
  checkPortlessDevScripts,
  checkPrimaryForegroundContrast,
  checkPromptCraftAndDocRefs,
  checkPublicMainLandmarks,
  checkRouteCreditMutations,
  checkSharedBoundary,
  checkWebIcons,
  checkWebInlineLocaleCopy,
  checkZhCreditsTerminology,
} from "./check-repo-invariants.ts";

function makeTempRepo(t: test.TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "berryon-invariants-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeFixture(root: string, relPath: string, content: string): void {
  const full = join(root, relPath);
  mkdirSync(join(full, ".."), { recursive: true });
  writeFileSync(full, content, "utf8");
}

test("current repository passes all 22 invariant checks", () => {
  const repoRoot = join(import.meta.dirname, "..");
  assert.deepEqual(checkAllRepoInvariants(repoRoot), []);
});

test("checkDrizzleTimestamps flags missing withTimezone across multiline definitions", (t) => {
  const root = makeTempRepo(t);
  writeFixture(
    root,
    "apps/api/src/db/schema-sample.ts",
    [
      'export const sample = pgTable("sample", {',
      '  goodAt: timestamp("good_at", {',
      '    mode: "date",',
      "    withTimezone: true,",
      "  }),",
      '  badAt: timestamp("bad_at").notNull(),',
      "});",
    ].join("\n"),
  );
  const violations = checkDrizzleTimestamps(root);
  assert.equal(violations.length, 1);
  assert.equal(violations[0]?.rule, "drizzle-timestamp-timezone");
  assert.match(violations[0]?.message ?? "", /bad_at/);
});

test("checkDrizzleJournalParity detects SQL/journal mismatches", (t) => {
  const root = makeTempRepo(t);
  writeFixture(root, "apps/api/drizzle/0001_init.sql", "SELECT 1;");
  writeFixture(
    root,
    "apps/api/drizzle/meta/_journal.json",
    JSON.stringify({ entries: [{ tag: "0002_missing" }] }),
  );
  const violations = checkDrizzleJournalParity(root);
  assert.equal(violations.length, 2);
});

test("route credit mutations and Hono AppType chain checks catch violations", (t) => {
  const root = makeTempRepo(t);
  writeFixture(
    root,
    "apps/api/src/routes/bad.ts",
    "await db.update(user).set({ balanceMicroUsd: 99 });",
  );
  writeFixture(root, "apps/api/src/routes/ok.ts", 'await db.update(user).set({ name: "Alice" });');
  writeFixture(root, "apps/api/src/index.ts", 'const app = new Hono();\napp.route("/x", bad);\n');
  const creditViolations = checkRouteCreditMutations(root);
  assert.equal(creditViolations.length, 1);
  assert.equal(creditViolations[0]?.file, "apps/api/src/routes/bad.ts");
  assert.equal(checkHonoAppTypeChain(root).length, 2);
});

test("Vertex AI, JSON repair, and package boundary checks catch forbidden imports", (t) => {
  const root = makeTempRepo(t);
  writeFixture(root, "apps/api/src/a.ts", 'import "@google-cloud/vertexai";');
  writeFixture(root, "apps/api/src/b.ts", 'import { jsonrepair } from "jsonrepair";');
  writeFixture(root, "packages/generation-core/src/c.ts", 'import fs from "node:fs";');
  writeFixture(root, "packages/shared/src/d.ts", 'import React from "react";');
  writeFixture(root, "apps/api/src/lib/image-processing.ts", 'import { readR2 } from "../lib/r2";');
  assert.equal(checkNoVertexAi(root).length, 1);
  assert.equal(checkNoJsonRepair(root).length, 1);
  assert.equal(checkGenerationCorePurity(root).length, 1);
  assert.equal(checkSharedBoundary(root).length, 1);
  assert.equal(checkMediaProcessorImageBoundary(root).length, 1);
});

test("Web, Portless, prompt-craft, mid-century terminology, and doc ref checks catch violations", (t) => {
  const root = makeTempRepo(t);
  writeFixture(
    root,
    "package.json",
    JSON.stringify({ scripts: { "check:pr": "node scripts/ci-check.mjs pr" } }),
  );
  writeFixture(
    root,
    "apps/api/package.json",
    JSON.stringify({ scripts: { dev: "PORTLESS=0 tsx src/index.ts" } }),
  );
  writeFixture(root, "apps/web/src/components/bad.tsx", 'import { Wand2 } from "lucide-react";');
  writeFixture(
    root,
    "apps/web/src/components/copy.tsx",
    'const title = i18n.language === "zh-CN" ? "标题" : "Title";',
  );
  writeFixture(
    root,
    "apps/web/src/components/canvas/panel.tsx",
    '<span className="text-marketing-accent" />',
  );
  writeFixture(
    root,
    "apps/web/src/pages/public/demo.tsx",
    "export default function Demo() { return <PublicHeader />; }",
  );
  writeFixture(
    root,
    "apps/api/src/routes/marketing-tools/bad-recipe.ts",
    'export const p = "8k, masterpiece, trending on artstation, no skincare";',
  );
  writeFixture(root, "apps/web/marketing/data/bad-copy.ts", 'export const zh = "中世纪复古海报";');
  writeFixture(root, "AGENTS.md", "Read [missing](docs/nope.md) and run `pnpm check:missing`.");

  assert.equal(checkPortlessDevScripts(root).length, 1);
  assert.equal(checkWebIcons(root).length, 1);
  assert.equal(checkWebInlineLocaleCopy(root).length, 1);
  assert.equal(checkMarketingTokenScope(root).length, 1);
  assert.equal(checkPublicMainLandmarks(root).length, 1);
  assert.equal(checkPromptCraftAndDocRefs(root).length, 6);
});

test("checkPaywallErrorStatus flags paywall codes sent with the wrong HTTP status", (t) => {
  const root = makeTempRepo(t);
  writeFixture(
    root,
    "apps/api/src/routes/bad-paywall.ts",
    [
      'return err(c, 403, "4x upscale requires a paid plan", "SUBSCRIPTION_REQUIRED");',
      'throw new GenerationTaskSubmissionError("Not enough", 400, "INSUFFICIENT_BALANCE");',
      "return err(",
      "  c,",
      "  403,",
      '  "Limit reached",',
      "  ERROR_CODES.LIMIT_REACHED,",
      ");",
    ].join("\n"),
  );
  writeFixture(
    root,
    "apps/api/src/routes/good-paywall.ts",
    [
      'return err(c, 402, "4x upscale requires a paid plan", "SUBSCRIPTION_REQUIRED");',
      'return err(c, 403, "Forbidden", "FORBIDDEN");',
      'throw new GenerationTaskSubmissionError("Model pro required", 402, "SUBSCRIPTION_REQUIRED");',
    ].join("\n"),
  );
  writeFixture(
    root,
    "apps/api/src/routes/bad-paywall.test.ts",
    'expect(err(c, 403, "x", "SUBSCRIPTION_REQUIRED"));',
  );
  const violations = checkPaywallErrorStatus(root);
  assert.deepEqual(
    violations.map((v) => [v.file, v.line]).sort((a, b) => Number(a[1]) - Number(b[1])),
    [
      ["apps/api/src/routes/bad-paywall.ts", 1],
      ["apps/api/src/routes/bad-paywall.ts", 2],
      ["apps/api/src/routes/bad-paywall.ts", 3],
    ],
  );
});

test("checkZhCreditsTerminology rejects 积分 in every zh-CN locale file", (t) => {
  const root = makeTempRepo(t);
  writeFixture(
    root,
    "apps/web/src/locales/zh-CN/new-feature.ts",
    'export default { cost: "{{n}} 积分" };',
  );
  writeFixture(root, "apps/web/src/locales/zh-CN/ok.ts", 'export default { cost: "{{n}} 算力" };');
  writeFixture(
    root,
    "apps/web/src/locales/zh-CN/projects.ts",
    'export default { a: "积分", b: "积分" };',
  );
  writeFixture(root, "apps/web/src/locales/en/new-feature.ts", 'export default { cost: "积分" };');
  assert.deepEqual(
    checkZhCreditsTerminology(root)
      .map((v) => v.file)
      .sort(),
    ["apps/web/src/locales/zh-CN/new-feature.ts", "apps/web/src/locales/zh-CN/projects.ts"],
  );
});

test("checkNewSourcesHaveFocusedTests requires a same-stem spec for new logic files, not JSX or copy", (t) => {
  const root = makeTempRepo(t);
  const files = {
    "apps/api/src/lib/prompt-policy/nudity.ts": "export const x = 1;",
    "apps/api/src/lib/covered.ts": "export const x = 1;",
    "apps/api/src/lib/covered-cases.test.ts": "",
    "apps/api/src/lib/nested.ts": "export const x = 1;",
    "apps/api/src/lib/__tests__/nested.test.ts": "",
    "packages/generation-core/src/content-policy.ts": "export const x = 1;",
    "apps/api/src/lib/types.ts": "export type X = 1;",
    "apps/api/src/lib/index.ts": "export {};",
    "apps/api/src/db/schema-sample.ts": "export const t = 1;",
    "apps/api/src/routes/agent/journey.test-helpers.ts": "export {};",
    "apps/web/src/components/new-widget.tsx": "export {};",
    "apps/web/src/lib/new-logic.ts": "export const x = 1;",
    "apps/web/src/hooks/use-tested.ts": "export const x = 1;",
    "apps/web/src/hooks/use-tested.test.ts": "",
    "apps/web/src/components/canvas/snap-math.ts": "export const x = 1;",
    "apps/web/src/locales/en/new-page.ts": "export default {};",
    "apps/web/src/lib/constants.ts": "export const X = 1;",
  };
  for (const [file, content] of Object.entries(files)) writeFixture(root, file, content);

  const violations = checkNewSourcesHaveFocusedTests(root, [
    ...Object.keys(files),
    "apps/api/src/lib/deleted-meanwhile.ts",
  ]);
  assert.deepEqual(
    violations.map((v) => [v.rule, v.file]),
    [
      ["new-source-focused-test", "apps/api/src/lib/prompt-policy/nudity.ts"],
      ["new-source-focused-test", "packages/generation-core/src/content-policy.ts"],
      ["new-source-focused-test", "apps/web/src/lib/new-logic.ts"],
      ["new-source-focused-test", "apps/web/src/components/canvas/snap-math.ts"],
    ],
  );
  assert.match(violations[0]?.message ?? "", /nudity\.test\.ts/);
  assert.deepEqual(checkNewSourcesHaveFocusedTests(root, []), []);
});

test("addedFilesSinceBase lists new files but not moved ones", (t) => {
  const root = mkdtempSync(join(tmpdir(), "invariants-added-"));
  // CI sets CI_BASE_SHA to a commit this scratch repository does not have.
  const ciBase = process.env.CI_BASE_SHA;
  delete process.env.CI_BASE_SHA;
  t.after(() => {
    if (ciBase !== undefined) process.env.CI_BASE_SHA = ciBase;
    rmSync(root, { recursive: true, force: true });
  });
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  writeFixture(
    root,
    "apps/web/marketing/lib/routes.ts",
    "export const a = 1;\nexport const b = 2;\n",
  );
  git("add", ".");
  git("commit", "-q", "-m", "base");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  mkdirSync(join(root, "apps/web/src/site/lib"), { recursive: true });
  git("mv", "apps/web/marketing/lib/routes.ts", "apps/web/src/site/lib/routes.ts");
  writeFixture(root, "apps/web/src/lib/new-logic.ts", "export const c = 3;\n");
  git("add", ".");
  assert.deepEqual(addedFilesSinceBase(root), ["apps/web/src/lib/new-logic.ts"]);
});

test("checkPrimaryForegroundContrast flags text-white paired directly with bg-primary", (t) => {
  const root = makeTempRepo(t);
  writeFixture(
    root,
    "apps/web/src/components/bad-btn.tsx",
    '<button className="rounded-lg bg-primary text-white">Retry</button>',
  );
  writeFixture(
    root,
    "apps/web/src/components/good-btn.tsx",
    [
      '<button className="rounded-lg bg-primary text-primary-foreground">Retry</button>',
      '<button className="bg-black/60 text-white hover:bg-primary hover:text-primary-foreground" />',
    ].join("\n"),
  );
  assert.deepEqual(
    checkPrimaryForegroundContrast(root).map((v) => [v.rule, v.file]),
    [["primary-foreground-contrast", "apps/web/src/components/bad-btn.tsx"]],
  );
});

test("checkCanvasPersistentChromeRoles forbids role=toolbar on persistent canvas chrome", (t) => {
  const root = makeTempRepo(t);
  writeFixture(
    root,
    "apps/web/src/components/canvas/canvas-rail-toolbar.tsx",
    '<div role="toolbar" aria-label="tools" />',
  );
  writeFixture(
    root,
    "apps/web/src/components/canvas/canvas-navigation-panel.tsx",
    '<div role="region" aria-label="nav" />',
  );
  assert.deepEqual(
    checkCanvasPersistentChromeRoles(root).map((v) => [v.rule, v.file]),
    [["canvas-persistent-chrome-role", "apps/web/src/components/canvas/canvas-rail-toolbar.tsx"]],
  );
});

test("checkPromptCraftAndDocRefs checks surviving docs/*.md paths and skips docs/i18n", (t) => {
  const root = makeTempRepo(t);
  writeFixture(root, "apps/web/src/components/ui/shimmer.tsx", "export function Shimmer() {}");
  writeFixture(
    root,
    "docs/UI_COMPONENT_GUIDELINES.md",
    "Use `apps/web/src/components/ui/shimmer.tsx` and never `apps/web/src/missing.tsx`.",
  );
  writeFixture(root, "docs/i18n/README.zh-CN.md", "Ignore legacy `apps/web/src/missing.tsx` here.");
  assert.deepEqual(
    checkPromptCraftAndDocRefs(root).map((v) => [v.rule, v.file]),
    [["agent-doc-missing-path", "docs/UI_COMPONENT_GUIDELINES.md"]],
  );
});

test("checkNoSpinnerWithShimmer forbids pairing BerryOrbit or animate-spin with Shimmer", (t) => {
  const root = makeTempRepo(t);
  writeFixture(
    root,
    "apps/web/src/components/canvas/bad-status.tsx",
    "export function Bad() { return <><BerryOrbit /><Shimmer>Working</Shimmer></>; }",
  );
  writeFixture(
    root,
    "apps/web/src/components/canvas/good-status.tsx",
    "export function Good() { return <Shimmer active={true}>Working</Shimmer>; }",
  );
  assert.deepEqual(
    checkNoSpinnerWithShimmer(root).map((v) => [v.rule, v.file]),
    [["no-spinner-with-shimmer", "apps/web/src/components/canvas/bad-status.tsx"]],
  );
});

test("menu handoffs detect timed callbacks, local handler references, synthetic clicks, and unwired useMenuHandoff", (t) => {
  const root = makeTempRepo(t);
  const file = "apps/web/src/example.tsx";
  const example = `import {DropdownMenuItem as Entry, useMenuHandoff} from "@/components/ui/dropdown-menu";
 import * as Menu from "@radix-ui/react-dropdown-menu";
 function openLater() { setTimeout(openPicker, 20); }
 const openViaClick = () => { ref.current?.querySelector("button")?.click(); };
 const menu=<>
 <Entry onSelect={() => window.requestAnimationFrame(openPicker)}/>
 <Menu.Item onClick={() => {setTimeout(openPicker, 30)}}/>
 <DropdownMenuItem onSelect={() => ref.current?.querySelector("button")?.click()}/>
 <DropdownMenuItem onSelect={openLater}/>
 <DropdownMenuItem onClick={openViaClick}/>
 <DropdownMenuItem onSelect={() => fileInput.current?.click()}/>
 <DropdownMenuItem onSelect={handoff.onSelect(openPicker)}>setTimeout()</DropdownMenuItem>
 <button onClick={() => setTimeout(work, 1)}/>
 </>;`;
  writeFixture(root, file, example);
  writeFixture(root, "apps/web/src/example.test.tsx", example);
  writeFixture(
    root,
    "apps/web/src/half-wired.tsx",
    `import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, useMenuHandoff } from "@/components/ui/dropdown-menu";
export function BadMenu({ id }: { id: string }) {
  const handoff = useMenuHandoff(id);
  return <DropdownMenu><DropdownMenuContent><DropdownMenuItem onSelect={handoff.onSelect(open)} /></DropdownMenuContent></DropdownMenu>;
}`,
  );
  writeFixture(
    root,
    "apps/web/src/declarative-good.tsx",
    `import { DropdownMenu, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
export function GoodMenu({ id }: { id: string }) {
  return <DropdownMenu handoffScope={id}><DropdownMenuContent><DropdownMenuItem onSelectAfterClose={open} /></DropdownMenuContent></DropdownMenu>;
}`,
  );
  assert.deepEqual(
    checkMenuHandoffs(root).map((v) => [v.file, v.line]),
    [
      [file, 3],
      [file, 4],
      [file, 6],
      [file, 7],
      [file, 8],
      ["apps/web/src/half-wired.tsx", 3],
    ],
  );
});
