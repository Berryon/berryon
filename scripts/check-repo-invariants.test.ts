import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  addedFilesSinceBase,
  BEFORE_ALL_LOCALE_LAUNCH_HREFS,
  checkAllRepoInvariants,
  checkApiTestsImportTheirSources,
  checkCanvasPersistentChromeRoles,
  checkDrizzleJournalParity,
  checkDrizzleTimestamps,
  checkGenerationCorePurity,
  checkHonoAppTypeChain,
  checkLaunchChangelogEntries,
  checkMarketingTokenScope,
  checkMediaProcessorImageBoundary,
  checkMenuHandoffs,
  checkModelLaunchCampaigns,
  checkNewSourcesHaveFocusedTests,
  checkNodeFlowComposerPopoverSides,
  checkNoJsonRepair,
  checkNoSpinnerWithShimmer,
  checkNoVertexAi,
  checkPaidProviderRoutesGuarded,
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
  MODELS_LAUNCHED_BEFORE_CAMPAIGNS,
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

test("current repository passes all 27 invariant checks", () => {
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
  t.after(() => rmSync(root, { recursive: true, force: true }));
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
  const ci = { CI_BASE_SHA: git("rev-parse", "HEAD").trim() };
  assert.deepEqual(addedFilesSinceBase(root, {}), ["apps/web/src/lib/new-logic.ts"]);
  assert.deepEqual(addedFilesSinceBase(root, ci), []);
  git("commit", "-q", "-m", "move and add");
  assert.deepEqual(addedFilesSinceBase(root, ci), ["apps/web/src/lib/new-logic.ts"]);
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

test("checkPaidProviderRoutesGuarded allows properly guarded routes, task helpers, admin routes, and pure helpers", (t) => {
  const root = makeTempRepo(t);
  // 1. Billed task submission helper
  writeFixture(
    root,
    "apps/api/src/routes/ai-images/generate.ts",
    [
      'import { Hono } from "hono";',
      'import { submitGenerationTask } from "../../lib/generation-task-service";',
      'export default new Hono().post("/", async (c) => submitGenerationTask({} as never));',
    ].join("\n"),
  );
  // 2. Direct paid provider route with BOTH billing and rate-limit guards
  writeFixture(
    root,
    "apps/api/src/routes/agent/flow-ai.ts",
    [
      'import { Hono } from "hono";',
      'import { isAgentRunBalanceBlocked } from "../../lib/agent-run-billing";',
      'import { chargeUsageAllowingNegative } from "../../lib/balance-service";',
      'import { checkRateLimit } from "../../lib/rate-limit";',
      'import { createDefaultFlowAiExecutor } from "./flow-ai-llm";',
      "const executor = createDefaultFlowAiExecutor();",
      'export default new Hono().post("/text", async () => {',
      '  checkRateLimit("flow:u1", { windowMs: 60_000, maxRequests: 30 });',
      '  await isAgentRunBalanceBlocked("u1");',
      "  await chargeUsageAllowingNegative({} as never);",
      "  return executor;",
      "});",
    ].join("\n"),
  );
  // 3. Durable TTS admission guard covering both budget/billing and rate limiting
  writeFixture(
    root,
    "apps/api/src/routes/tts.ts",
    [
      'import { Hono } from "hono";',
      'import { getFalClient } from "../lib/media-byok-context";',
      'import { admitTtsRequest } from "../lib/tts-requests";',
      "async function subscribeTtsAudio() { return getFalClient(); }",
      'export const ttsRoute = new Hono().post("/generate", async () => {',
      "  await admitTtsRequest({} as never, {} as never);",
      "  return subscribeTtsAudio();",
      "});",
    ].join("\n"),
  );
  // 4. Pure helper module without `new Hono()` calling a paid provider
  writeFixture(
    root,
    "apps/api/src/routes/agent/flow-ai-llm.ts",
    [
      'import { createAgentModelAdapter } from "../../lib/agent-model/factory";',
      "export function createDefaultFlowAiExecutor() { return createAgentModelAdapter; }",
    ].join("\n"),
  );
  // 5. Admin route calling a paid provider
  writeFixture(
    root,
    "apps/api/src/routes/admin-diagnostics.ts",
    [
      'import { Hono } from "hono";',
      'import { getFalClient } from "../lib/media-byok-context";',
      'export default new Hono().post("/", async () => getFalClient());',
    ].join("\n"),
  );
  // 6. Regular CRUD route with no paid provider calls
  writeFixture(
    root,
    "apps/api/src/routes/projects.ts",
    'import { Hono } from "hono";\nexport default new Hono().post("/list", async () => ({}));\n',
  );

  assert.deepEqual(checkPaidProviderRoutesGuarded(root), []);
});

test("checkPaidProviderRoutesGuarded flags Hono routes missing billing or rate-limit guards", (t) => {
  const root = makeTempRepo(t);
  // Missing billing/balance guard (only checkAIRateLimit, plus generation-task-service-helpers error import)
  writeFixture(
    root,
    "apps/api/src/routes/ai-images/unguarded-billing.ts",
    [
      "/**",
      " * Multiline header comment",
      " */",
      'import { Hono } from "hono";',
      'import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";',
      'import { getFalClient } from "../../lib/media-byok-context";',
      'import { checkAIRateLimit } from "./helpers";',
      'export default new Hono().post("/", async (c) => {',
      '  checkAIRateLimit(c, "u1");',
      "  void GenerationTaskSubmissionError;",
      "  return getFalClient();",
      "});",
    ].join("\n"),
  );
  // Missing rate-limit guard (only billing guard)
  writeFixture(
    root,
    "apps/api/src/routes/ai-images/unguarded-ratelimit.ts",
    [
      'import { Hono } from "hono";',
      'import { createAgentModelAdapter } from "../../lib/agent-model/factory";',
      'import { isAgentRunBalanceBlocked } from "../../lib/agent-run-billing";',
      'export default new Hono().post("/", async () => {',
      '  await isAgentRunBalanceBlocked("u1");',
      "  return createAgentModelAdapter({} as never, undefined);",
      "});",
    ].join("\n"),
  );
  // Missing both billing and rate-limit guards
  writeFixture(
    root,
    "apps/api/src/routes/agent/unguarded-both.ts",
    [
      'import { Hono } from "hono";',
      'import { createDefaultFlowAiExecutor } from "./flow-ai-llm";',
      'export default new Hono().post("/plan", async () => createDefaultFlowAiExecutor());',
    ].join("\n"),
  );
  // Pre-submission paid review before submitGenerationTask without a pre-review balance guard
  writeFixture(
    root,
    "apps/api/src/routes/marketing-tools/video.ts",
    [
      'import { Hono } from "hono";',
      'import { reviewPrivateAvatar } from "../../lib/apimart-private-avatar";',
      'import { submitGenerationTask } from "../../lib/generation-task-service";',
      'import { checkAIRateLimit } from "../ai-images/helpers";',
      'export default new Hono().post("/private-avatar", async (c) => {',
      '  checkAIRateLimit(c, "u1");',
      "  await reviewPrivateAvatar();",
      "  return submitGenerationTask();",
      "});",
    ].join("\n"),
  );
  // Bare unused imports + .onError instanceof check + multi-handler masking
  writeFixture(
    root,
    "apps/api/src/routes/agent/multi-evasion.ts",
    [
      'import { Hono } from "hono";',
      'import { AgentChatRateLimitError } from "../../lib/agent-chat-rate-limit";',
      'import { isAgentRunBalanceBlocked } from "../../lib/agent-run-billing";',
      'import { checkRateLimit } from "../../lib/rate-limit";',
      'import { continueAgentQuestion } from "./question-continuation";',
      "const app = new Hono();",
      "app.onError((e) => (e instanceof AgentChatRateLimitError ? null : undefined));",
      'app.post("/guarded", async () => {',
      '  await isAgentRunBalanceBlocked("u1");',
      '  checkRateLimit("u1", { windowMs: 1000, maxRequests: 1 });',
      "  return continueAgentQuestion();",
      "});",
      'app.post("/unguarded", async () => continueAgentQuestion());',
    ].join("\n"),
  );
  // Passed-in Hono router + hoisted handler declaration (no `new Hono()`)
  writeFixture(
    root,
    "apps/api/src/routes/ai-images/mounted.ts",
    [
      'import type { Hono } from "hono";',
      'import { getFalClient } from "../../lib/media-byok-context";',
      'export function mount(app: Hono) { app.post("/run", handle); }',
      "async function handle() { return getFalClient(); }",
    ].join("\n"),
  );
  // Chained MemberExpression (`c.var.aiService.generateImage`), destructured alias, and top-level SDK client
  writeFixture(
    root,
    "apps/api/src/routes/ai-images/chained-members.ts",
    [
      'import { Hono } from "hono";',
      'import OpenAI from "openai";',
      "const client = new OpenAI();",
      "const app = new Hono();",
      'app.post("/direct-chain", async (c) => c.var.aiService.generateImage({}));',
      'app.post("/destructured-alias", async (c) => {',
      "  const { aiService: svc } = c.var;",
      "  return svc.generateImage({});",
      "});",
      'app.post("/sdk-chain", async () => client.chat.completions.create({}));',
      "export default app;",
    ].join("\n"),
  );

  const violations = checkPaidProviderRoutesGuarded(root);
  assert.deepEqual(
    violations.map((v) => [v.rule, v.file, v.line]),
    [
      ["paid-provider-route-guard", "apps/api/src/routes/agent/multi-evasion.ts", 13],
      ["paid-provider-route-guard", "apps/api/src/routes/agent/unguarded-both.ts", 3],
      ["paid-provider-route-guard", "apps/api/src/routes/ai-images/chained-members.ts", 5],
      ["paid-provider-route-guard", "apps/api/src/routes/ai-images/chained-members.ts", 8],
      ["paid-provider-route-guard", "apps/api/src/routes/ai-images/chained-members.ts", 10],
      ["paid-provider-route-guard", "apps/api/src/routes/ai-images/mounted.ts", 4],
      ["paid-provider-route-guard", "apps/api/src/routes/ai-images/unguarded-billing.ts", 11],
      ["paid-provider-route-guard", "apps/api/src/routes/ai-images/unguarded-ratelimit.ts", 6],
      ["paid-provider-route-guard", "apps/api/src/routes/marketing-tools/video.ts", 7],
    ],
  );
  assert.match(violations[0]?.message ?? "", /both a billing\/balance guard and a rate-limit/);
  assert.match(violations[1]?.message ?? "", /both a billing\/balance guard and a rate-limit/);
  assert.match(violations[2]?.message ?? "", /both a billing\/balance guard and a rate-limit/);
  assert.match(violations[3]?.message ?? "", /both a billing\/balance guard and a rate-limit/);
  assert.match(violations[4]?.message ?? "", /both a billing\/balance guard and a rate-limit/);
  assert.match(violations[5]?.message ?? "", /both a billing\/balance guard and a rate-limit/);
  assert.match(violations[6]?.message ?? "", /billing\/balance guard/);
  assert.match(violations[7]?.message ?? "", /rate-limit\/admission guard/);
  assert.match(violations[8]?.message ?? "", /billing\/balance guard/);
});

test("checkNodeFlowComposerPopoverSides allows bottom/right composer popovers and corner top popovers", (t) => {
  const root = makeTempRepo(t);
  writeFixture(
    root,
    "apps/web/src/components/node-flow/image-parameters.tsx",
    [
      'import { Popover, PopoverContent } from "@/components/ui/popover";',
      'export function Params() { return <Popover><PopoverContent side="bottom" /></Popover>; }',
    ].join("\n"),
  );
  writeFixture(
    root,
    "apps/web/src/components/node-flow/video-controls.tsx",
    [
      'import { Popover, PopoverContent } from "@/components/ui/popover";',
      'export function Video() { return <Popover><PopoverContent side="bottom" /></Popover>; }',
    ].join("\n"),
  );
  writeFixture(
    root,
    "apps/web/src/components/node-flow/image-model-menu.tsx",
    [
      'import { Popover, PopoverContent } from "@/components/ui/popover";',
      'import { Tooltip, TooltipContent } from "@/components/ui/tooltip";',
      "export function ModelMenu() {",
      '  return <Popover><PopoverContent side="bottom"><Tooltip><TooltipContent side="top" /></Tooltip></PopoverContent></Popover>;',
      "}",
    ].join("\n"),
  );
  writeFixture(
    root,
    "apps/web/src/components/node-flow/help-menu.tsx",
    'export function HelpMenu() { return <PopoverContent side="top" />; }',
  );
  writeFixture(
    root,
    "apps/web/src/components/node-flow/shortcuts.tsx",
    'export function Shortcuts() { return <PopoverContent side="top" />; }',
  );

  assert.deepEqual(checkNodeFlowComposerPopoverSides(root), []);
});

test('checkNodeFlowComposerPopoverSides flags side="top" regressions in composer popover components', (t) => {
  const root = makeTempRepo(t);
  writeFixture(
    root,
    "apps/web/src/components/node-flow/image-parameters.tsx",
    [
      'import { Popover, PopoverContent } from "@/components/ui/popover";',
      "export function Params() {",
      '  return <Popover><PopoverContent side="top" /></Popover>;',
      "}",
    ].join("\n"),
  );
  writeFixture(
    root,
    "apps/web/src/components/node-flow/video-controls.tsx",
    [
      'import { PopoverContent as ComposerSheet } from "@/components/ui/popover";',
      'import { SelectContent } from "@/components/ui/select";',
      'const TOP = "top";',
      'export function Video() { return <><ComposerSheet side={TOP} /><SelectContent side="top" /></>; }',
    ].join("\n"),
  );
  writeFixture(
    root,
    "apps/web/src/components/node-flow/image-model-menu.tsx",
    [
      'import { PopoverContent } from "@/components/ui/popover";',
      'export function ModelMenu({ compact }: { compact: boolean }) { return <PopoverContent side={compact ? "top" : "bottom"} />; }',
    ].join("\n"),
  );
  writeFixture(
    root,
    "apps/web/src/components/node-flow/mention-picker.tsx",
    [
      'import { PopoverContent } from "@/components/ui/popover";',
      'const POPOVER_PROPS = { side: "top" };',
      "export function MentionPicker() { return <PopoverContent {...POPOVER_PROPS} />; }",
    ].join("\n"),
  );

  assert.deepEqual(
    checkNodeFlowComposerPopoverSides(root).map((v) => [v.rule, v.file, v.line]),
    [
      [
        "node-flow-composer-popover-side",
        "apps/web/src/components/node-flow/image-parameters.tsx",
        3,
      ],
      [
        "node-flow-composer-popover-side",
        "apps/web/src/components/node-flow/video-controls.tsx",
        4,
      ],
      [
        "node-flow-composer-popover-side",
        "apps/web/src/components/node-flow/video-controls.tsx",
        4,
      ],
      [
        "node-flow-composer-popover-side",
        "apps/web/src/components/node-flow/image-model-menu.tsx",
        2,
      ],
      [
        "node-flow-composer-popover-side",
        "apps/web/src/components/node-flow/mention-picker.tsx",
        3,
      ],
    ],
  );
});

const registryPath = "packages/shared/src/config/model-registry.ts";
const modelRoutesPath = "apps/web/src/site/data/model-routes.ts";
const campaignsPath = "apps/web/src/lib/release-campaign.ts";
const staticPath = "apps/web/src/site/lib/marketing-routes.ts";
const publicPath = "apps/web/public-routes.ts";
const modulePath = "apps/web/src/pages/public/happywan.tsx";
const changelogPath = "apps/web/marketing/data/changelog-entries/v1-launch.ts";
const cloud = { mode: "cloud" } as const;

const launch = {
  id: "2026-12-happywan",
  modelId: "happywan",
  modelIds: ["happywan", "happywan-prime"],
  label: { en: "HappyWan", "zh-CN": "快乐", ja: "HappyWan", ko: "HappyWan" },
  href: "/happywan",
  startedAt: "2026-12-09T00:00:00.000Z",
  activeDays: 30,
};

function writeLaunchFixture(root: string, href = launch.href) {
  writeFixture(
    root,
    registryPath,
    `
    export const IMAGE_MODEL_REGISTRY = {"seedream-5.5": {id:"seedream-5.5"}};
    export const VIDEO_MODEL_REGISTRY = {happywan:{id:'happywan'}, "happywan-prime": { id:"happywan-prime" }} as const;
    const unrelated = {id: "ignored"};
  `,
  );
  writeFixture(
    root,
    modelRoutesPath,
    `export const modelPageRoutes: Record<string,string> = ${JSON.stringify({ happywan: href, "happywan-prime": href })};`,
  );
  writeFixture(
    root,
    campaignsPath,
    `export const RELEASE_CAMPAIGNS = ${JSON.stringify([{ ...launch, href }])} satisfies ReleaseCampaign[];`,
  );
  writeFixture(
    root,
    staticPath,
    `export const STATIC_MARKETING_PATHS = ${JSON.stringify([href])} as const;`,
  );
}

function writePublicRoutes(
  root: string,
  row: Record<string, unknown> = {},
  noindex: string[] = [],
  preview: string[] = [],
) {
  writeFixture(
    root,
    publicPath,
    `
    export const LOCALIZED_PUBLIC_LOCALES = ["zh-CN","ja","ko"] as const;
    export const publicNoindexPaths = ${JSON.stringify(noindex)};
    export const publicPreviewPaths = ${JSON.stringify(preview)};
    export const publicRouteEntries = [{path:"",module:"pages/root.tsx"},${JSON.stringify({ path: "happywan", module: "pages/public/happywan.tsx", ...row })}];
  `,
  );
}

function writeEntry(
  root: string,
  meta: Record<string, unknown> = {},
  body = "[Try](/happywan)",
  bodyZh = "[试用](/zh-CN/happywan)",
) {
  writeFixture(
    root,
    changelogPath,
    `
    export const meta = ${JSON.stringify({ version: "v1.0.0", date: "2026-12-02", title: "HappyWan release", titleZh: "快乐上线", ...meta })} as const;
    export const body = ${JSON.stringify(body)};
    export const bodyZh = ${JSON.stringify(bodyZh)};
  `,
  );
}

function launchErrors(root: string, options?: Parameters<typeof checkModelLaunchCampaigns>[1]) {
  return checkModelLaunchCampaigns(root, options)
    .map((v) => v.message)
    .join("\n");
}

test("the pre-campaign exception is frozen at the original 34 model IDs", () => {
  assert.deepEqual([...MODELS_LAUNCHED_BEFORE_CAMPAIGNS].sort(), [
    "flux-2-pro",
    "flux-3-image",
    "flux-3-image-klein",
    "gpt-image-1.5",
    "gpt-image-2",
    "gpt-image-2.5-flare",
    "gpt-image-2.5-sunburst",
    "gpt-image-2.6-flare",
    "gpt-image-2.6-sunburst",
    "grok-imagine-video-1.5",
    "happy-horse",
    "ideogram-4.5",
    "kling-v3-pro",
    "kling-v4-image",
    "kling-v4-long-image",
    "magi-2",
    "midjourney-v7",
    "midjourney-v8.1",
    "midjourney-v8.2",
    "minimax-h3",
    "nano-banana-2",
    "nano-banana-2.1",
    "nano-banana-pro",
    "seedance-2-5-flash",
    "seedance-2.0",
    "seedance-2.0-fast",
    "seedance-2.5",
    "seedance-v1.5-pro",
    "seedream-4.5",
    "seedream-5-lite",
    "seedream-5-pro",
    "seedream-5.5",
    "veo-3.1-fast-generate-preview",
    "veo-3.1-generate-preview",
  ]);
});

test("explicit same-modality families share a landing page, legacy models can omit it", (t) => {
  const root = makeTempRepo(t);
  writeLaunchFixture(root);
  assert.deepEqual(checkModelLaunchCampaigns(root), []);
  writeFixture(
    root,
    campaignsPath,
    `export const RELEASE_CAMPAIGNS = [${JSON.stringify({ ...launch, modelIds: undefined })}];`,
  );
  assert.match(launchErrors(root), /happywan-prime.*not announced/);
  writeFixture(
    root,
    registryPath,
    `export const IMAGE_MODEL_REGISTRY = {"seedream-5.5": {id:"seedream-5.5"}};
    export const VIDEO_MODEL_REGISTRY = {happywan:{id:"happywan"},another:{id:"another"}};`,
  );
  assert.match(launchErrors(root), /another.*no landing page/);
  writeFixture(
    root,
    modelRoutesPath,
    'export const modelPageRoutes = {happywan:"/happywan",another:"/happywan"};',
  );
  assert.match(launchErrors(root), /another.*not announced/);
});

test("a single-model launch may omit modelIds and inherit all public locales", (t) => {
  const root = makeTempRepo(t);
  writeLaunchFixture(root);
  writeFixture(
    root,
    registryPath,
    `export const IMAGE_MODEL_REGISTRY = {"seedream-5.5":{id:"seedream-5.5"}};
    export const VIDEO_MODEL_REGISTRY = {happywan:{id:"happywan"}};`,
  );
  writeFixture(
    root,
    campaignsPath,
    `export const RELEASE_CAMPAIGNS = [${JSON.stringify({ ...launch, modelIds: undefined })}];`,
  );
  writeFixture(root, modulePath, "export const handle = {indexable:true};");
  writePublicRoutes(root);
  assert.deepEqual(checkModelLaunchCampaigns(root, cloud), []);
  writeFixture(
    root,
    publicPath,
    `export const LOCALIZED_PUBLIC_LOCALES = ["zh-CN"];
    export const publicNoindexPaths = [];
    export const publicPreviewPaths = [];
    export const publicRouteEntries = [{path:"happywan", module:"pages/public/happywan.tsx"}];`,
  );
  assert.match(launchErrors(root, cloud), /locales/);
});

test("campaigns cannot omit the primary, overlap, cross modalities, or have malformed metadata", (t) => {
  const root = makeTempRepo(t);
  writeLaunchFixture(root);
  for (const [patch, expected] of [
    [{ modelIds: ["happywan-prime"] }, /modelIds/],
    [{ modelIds: ["happywan", "happywan"] }, /unique/],
    [{ modelIds: ["happywan", "seedream-5.5"] }, /same modality/],
    [{ modelIds: ["happywan", "unknown"] }, /not in the model registry/],
    [{ href: "/old-page" }, /links to.*old-page.*landing page/],
    [{ id: " " }, /campaign id/],
    [{ startedAt: "yesterday" }, /startedAt/],
    [{ startedAt: "2026-02-30T00:00:00Z" }, /startedAt/],
    [{ activeDays: 0 }, /activeDays/],
    [{ activeDays: -1 }, /activeDays/],
    [{ activeDays: "30" }, /activeDays/],
  ] as const) {
    writeFixture(
      root,
      campaignsPath,
      `export const RELEASE_CAMPAIGNS = ${JSON.stringify([{ ...launch, ...patch }])};`,
    );
    assert.match(launchErrors(root), expected);
  }
  for (const locale of Object.keys(launch.label)) {
    writeFixture(
      root,
      campaignsPath,
      `export const RELEASE_CAMPAIGNS = ${JSON.stringify([{ ...launch, label: { ...launch.label, [locale]: undefined } }])};`,
    );
    assert.match(launchErrors(root), /label/);
  }
  for (const id of [launch.id, "distinct"]) {
    writeFixture(
      root,
      campaignsPath,
      `export const RELEASE_CAMPAIGNS = ${JSON.stringify([launch, { ...launch, id }])};`,
    );
    assert.match(
      launchErrors(root),
      id === launch.id ? /duplicate campaign id/ : /belongs to both/,
    );
  }
});

test("matching URLs cannot use a generator preset, hub or noncanonical slug", (t) => {
  const root = makeTempRepo(t);
  for (const href of [
    "/ai-video-generator?model=muse-video-2#model-generator",
    "/ai-video-generator",
    "/new-generator",
    "/happywan#start",
    "/happywan?demo",
    "/",
    "/app",
    "/changelog",
    "/models",
    "/tools",
    "/pricing",
    "//example.org",
    "/changelog/muse-video-2",
    "/tools/../new-model",
    "/Bad-Slug",
    "/bad--slug",
  ]) {
    writeLaunchFixture(root, href);
    assert.match(launchErrors(root), /dedicated model page/, href);
  }
});

test("empty, unsupported or malformed launch sources cannot silently remove an obligation", (t) => {
  const root = makeTempRepo(t);
  for (const [file, source] of [
    [
      registryPath,
      "export const IMAGE_MODEL_REGISTRY = {}; export const VIDEO_MODEL_REGISTRY = {};",
    ],
    [registryPath, "export const IMAGE_MODEL_REGISTRY = { ...models };"],
    [registryPath, 'export const IMAGE_MODEL_REGISTRY = {happywan:{id:"other"}};'],
    [
      registryPath,
      'export const IMAGE_MODEL_REGISTRY = {happywan:{id:"happywan"}}; export const VIDEO_MODEL_REGISTRY = {video: makeModel()};',
    ],
    [registryPath, 'export const IMAGE_MODEL_REGISTRY = {happywan:{id:"happywan"}};'],
    [modelRoutesPath, "export const modelPageRoutes = {};"],
    [modelRoutesPath, 'export const modelPageRoutes = {happywan:"/happywan",...others};'],
    [modelRoutesPath, "export const modelPageRoutes = {happywan: resolveRoute()};"],
    [campaignsPath, "export const RELEASE_CAMPAIGNS = [];"],
    [campaignsPath, "export const RELEASE_CAMPAIGNS = ["],
    [campaignsPath, `export const RELEASE_CAMPAIGNS = [${JSON.stringify(launch)},...others];`],
    [campaignsPath, `export const RELEASE_CAMPAIGNS = [${JSON.stringify(launch)},other];`],
    [staticPath, 'export const STATIC_MARKETING_PATHS = ["/other"];'],
    [staticPath, "export const STATIC_MARKETING_PATHS = [];"],
    [staticPath, 'export const ignored = ["/happywan"];'],
  ]) {
    writeLaunchFixture(root);
    writeFixture(root, file, source);
    assert.equal(checkModelLaunchCampaigns(root)[0]?.file, file, source);
  }
});

test("Cloud detection requires both markers, forced modes are deterministic and missing inputs fail", (t) => {
  const root = makeTempRepo(t);
  writeLaunchFixture(root);
  writeFixture(root, ".upstream-sync-sha", "abc");
  assert.deepEqual(checkModelLaunchCampaigns(root), []);
  assert.deepEqual(checkLaunchChangelogEntries(root), []);
  assert.match(launchErrors(root, cloud), /public-routes\.ts/);
  assert.match(launchErrors(root, cloud), /pages\/public/);
  assert.match(checkLaunchChangelogEntries(root, cloud)[0].message, /changelog-entries/);
  writeFixture(root, "apps/generation-runtime/package.json", "{}");
  assert.match(launchErrors(root), /public-routes\.ts/);
  assert.match(checkLaunchChangelogEntries(root)[0].message, /changelog-entries/);
  assert.deepEqual(checkModelLaunchCampaigns(root, { mode: "oss" }), []);
  assert.deepEqual(checkLaunchChangelogEntries(root, { mode: "oss" }), []);
});

test("Cloud launches require a public, indexable module and all four locales", (t) => {
  const root = makeTempRepo(t);
  writeLaunchFixture(root);
  writeFixture(root, modulePath, "export const handle = {indexable:true} as const;");
  writePublicRoutes(root);
  assert.deepEqual(checkModelLaunchCampaigns(root, cloud), []);
  writePublicRoutes(root, { locales: ["zh-CN", "ja", "ko"] });
  assert.deepEqual(checkModelLaunchCampaigns(root, cloud), []);
  writePublicRoutes(root, { path: "other" });
  assert.match(launchErrors(root, cloud), /not registered/);
  writePublicRoutes(root, { module: "pages/public/missing.tsx" });
  assert.match(launchErrors(root, cloud), /missing.tsx/);
  writePublicRoutes(root, { module: "pages/public/../other.tsx" });
  assert.match(launchErrors(root, cloud), /pages\/public/);
  for (const locales of [[], ["zh-CN"], ["ko", "ja"]]) {
    writePublicRoutes(root, { locales });
    assert.match(launchErrors(root, cloud), /locales/);
  }
  for (const path of ["/happywan", "happywan", "/zh-CN/happywan"]) {
    writePublicRoutes(root, {}, [path]);
    assert.match(launchErrors(root, cloud), /publicNoindexPaths/);
    writePublicRoutes(root, {}, [], [path]);
    assert.match(launchErrors(root, cloud), /publicPreviewPaths/);
  }
  writePublicRoutes(root);
  for (const source of [
    "export const handle = {indexable:false};",
    "const handle = {indexable:true};",
    "export const handle = {indexable:true,...override};",
  ]) {
    writeFixture(root, modulePath, source);
    assert.ok(launchErrors(root, cloud), source);
  }
});

test("Cloud public-routes supports spread collections, checks localized noindex spreads, and freezes pre-all-locale exemption", (t) => {
  assert.deepEqual([...BEFORE_ALL_LOCALE_LAUNCH_HREFS], ["/kling-image-4-0-long-image"]);
  const root = makeTempRepo(t);
  writeLaunchFixture(root);
  writeFixture(root, modulePath, "export const handle = {indexable:true};");
  writeFixture(
    root,
    publicPath,
    `
    export const LOCALIZED_PUBLIC_LOCALES = ["zh-CN","ja","ko"] as const;
    export const publicPreviewPaths = [
      "/ai-thumbnail-generator",
      ...LOCALIZED_PUBLIC_LOCALES.map((locale) => \`/\${locale}/ai-thumbnail-generator\`),
    ];
    export const publicNoindexPaths = [
      ...publicPreviewPaths,
      "/photo-to-cartoon",
      ...LOCALIZED_PUBLIC_LOCALES.map((locale) => \`/\${locale}/photo-to-cartoon\`),
    ];
    export const publicRouteEntries = [
      { path: "", module: "pages/root.tsx" },
      ...blogPosts.map((post) => ({ id: post.slug, path: post.slug, module: "pages/public/blog.tsx" })),
      { id: "happywan", path: "happywan", module: "pages/public/happywan.tsx" },
    ];
  `,
  );
  assert.deepEqual(checkModelLaunchCampaigns(root, cloud), []);

  writeFixture(
    root,
    publicPath,
    `
    export const LOCALIZED_PUBLIC_LOCALES = ["zh-CN","ja","ko"] as const;
    export const publicPreviewPaths = [];
    export const publicNoindexPaths = [];
    export const publicRouteEntries = [
      ...["happywan"].map((slug) => ({ id: slug, path: slug, module: "pages/public/happywan.tsx" })),
    ];
  `,
  );
  assert.match(launchErrors(root, cloud), /unsupported publicRouteEntries/);

  writeFixture(
    root,
    publicPath,
    `
    export const LOCALIZED_PUBLIC_LOCALES = ["zh-CN","ja","ko"] as const;
    export const publicPreviewPaths = [];
    export const publicNoindexPaths = [
      ...["happywan"].map((slug) => \`/\${slug}\`),
    ];
    export const publicRouteEntries = [
      { id: "happywan", path: "happywan", module: "pages/public/happywan.tsx" },
    ];
  `,
  );
  assert.match(launchErrors(root, cloud), /unsupported publicNoindexPaths/);

  writeFixture(
    root,
    publicPath,
    `
    export const LOCALIZED_PUBLIC_LOCALES = ["zh-CN","ja","ko"] as const;
    export const publicPreviewPaths = [];
    export const publicNoindexPaths = [
      ...LOCALIZED_PUBLIC_LOCALES.map((locale) => \`/\${locale}/happywan\`),
    ];
    export const publicRouteEntries = [
      { id: "happywan", path: "happywan", module: "pages/public/happywan.tsx" },
    ];
  `,
  );
  assert.match(launchErrors(root, cloud), /publicNoindexPaths/);

  writeFixture(
    root,
    modelRoutesPath,
    'export const modelPageRoutes = {happywan:"/happywan","happywan-prime":"/happywan"}; export const newModelPageSlugs = ["happywan"];',
  );
  writeFixture(
    root,
    publicPath,
    `
    export const LOCALIZED_PUBLIC_LOCALES = ["zh-CN","ja","ko"] as const;
    export const publicPreviewPaths = [];
    export const publicNoindexPaths = [];
    export const publicRouteEntries = [
      ...newModelPageSlugs.map((slug) => ({ id: slug, path: slug, module: "pages/public/model-introduction.tsx" })),
      { id: "happywan", path: "happywan", module: "pages/public/happywan.tsx" },
    ];
  `,
  );
  assert.match(launchErrors(root, cloud), /duplicate public route "\/happywan"/);
});

test("Cloud changelog requires dated, named, bilingual links outside fenced examples", (t) => {
  const root = makeTempRepo(t);
  writeLaunchFixture(root);
  writeEntry(root);
  assert.deepEqual(checkLaunchChangelogEntries(root, cloud), []);
  for (const meta of [
    { version: " " },
    { date: "2026-12-01" },
    { date: "2027-02-29" },
    { date: "2026-12-9" },
    { title: "Other release" },
    { titleZh: "" },
  ]) {
    writeEntry(root, meta);
    assert.equal(checkLaunchChangelogEntries(root, cloud)[0]?.rule, "launch-changelog-entry");
  }
  for (const [en, zh] of [
    ["HappyWan is live", "新模型上线"],
    ["[Try](/ai-video-generator?model=happywan)", "[试用](/zh-CN/happywan)"],
    ["[Try](/happywan)", "[试用](/happywan)"],
    ["![image](/happywan)", "[试用](/zh-CN/happywan)"],
    ["[Try](/happywan-plus)", "[试用](/zh-CN/happywan)"],
    ["```md\n[Try](/happywan)\n```", "[试用](/zh-CN/happywan)"],
    ["[Try](/happywan)", "~~~\n[试用](/zh-CN/happywan)\n~~~"],
  ]) {
    writeEntry(root, {}, en, zh);
    assert.equal(checkLaunchChangelogEntries(root, cloud).length, 1);
  }
  writeEntry(root, {}, "````md\n```\n````\n[Try](/happywan)");
  assert.deepEqual(checkLaunchChangelogEntries(root, cloud), []);
  const other = "apps/web/marketing/data/changelog-entries/v2.ts";
  writeFixture(root, other, "export const meta = fromFile();");
  assert.equal(checkLaunchChangelogEntries(root, cloud)[0]?.file, other);
  writeFixture(root, other, "export const meta = {");
  assert.equal(checkLaunchChangelogEntries(root, cloud)[0]?.file, other);
});

test("checkApiTestsImportTheirSources flags API tests that CI cannot link to their sources", (t) => {
  const root = makeTempRepo(t);
  for (const name of ["guard", "worker", "tool"])
    writeFixture(root, `apps/api/src/${name}.ts`, "export {};\n");
  const check = (name: string, content: string) => {
    writeFixture(root, `apps/api/src/${name}.test.ts`, content);
    const found = checkApiTestsImportTheirSources(root).map(({ file, line }) => [file, line]);
    rmSync(join(root, `apps/api/src/${name}.test.ts`));
    return found;
  };
  const bundle = 'build({ entryPoints: [path.join(import.meta.dirname, "worker.ts")] });\n';
  const read = 'readFileSync(new URL("./tool.ts", import.meta.url), "utf8");\n';

  assert.deepEqual(check("a", 'const path = "./guard";\nawait import(path);\n'), [
    ["apps/api/src/a.test.ts", 2],
  ]);
  assert.deepEqual(check("a", bundle), [["apps/api/src/a.test.ts", 1]]);
  assert.deepEqual(check("a", read), [["apps/api/src/a.test.ts", 1]]);
  assert.deepEqual(check("a", `void (() => import("./worker"));\n${bundle}`), []);
  assert.deepEqual(check("a", `import "./tool";\n${read}`), []);
  assert.deepEqual(check("worker", bundle), [["apps/api/src/worker.test.ts", 1]]);
  assert.deepEqual(check("a", 'readFileSync(new URL("./clip.mp4", import.meta.url));\n'), []);
});
