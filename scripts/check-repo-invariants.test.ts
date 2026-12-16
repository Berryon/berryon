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

test("current repository passes all 26 invariant checks", () => {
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

function writeLaunchFixture(
  root: string,
  {
    registry = ["seedream-5.5", "new-model"],
    routes = { "seedream-5.5": "/seedream-5-5", "new-model": "/new-model" },
    campaigns = [{ modelId: "new-model", href: "/new-model", startedAt: "2026-12-09" }],
  }: {
    registry?: string[];
    routes?: Record<string, string>;
    campaigns?: { modelId: string; href: string; startedAt: string }[];
  } = {},
): void {
  writeFixture(
    root,
    "packages/shared/src/config/model-registry.ts",
    registry.map((id) => `  "${id}": {\n    id: "${id}",\n  },`).join("\n"),
  );
  writeFixture(
    root,
    "apps/web/src/site/data/model-routes.ts",
    [
      "export const modelPageRoutes: Record<string, string> = {",
      ...Object.entries(routes).map(([id, href]) => `  "${id}": "${href}",`),
      "};",
    ].join("\n"),
  );
  writeFixture(
    root,
    "apps/web/src/lib/release-campaign.ts",
    [
      "export const RELEASE_CAMPAIGNS: ReleaseCampaign[] = [",
      ...campaigns.map((campaign) =>
        [
          "  {",
          `    modelId: "${campaign.modelId}",`,
          '    label: { en: "New Model", "zh-CN": "New Model" },',
          `    href: "${campaign.href}",`,
          `    startedAt: "${campaign.startedAt}T00:00:00.000Z",`,
          "  },",
        ].join("\n"),
      ),
      "];",
    ].join("\n"),
  );
}

test("checkModelLaunchCampaigns passes an announced launch and ignores models live before the rule", (t) => {
  const root = makeTempRepo(t);
  writeLaunchFixture(root);
  assert.deepEqual(checkModelLaunchCampaigns(root), []);
});

test("checkModelLaunchCampaigns flags a new model without a landing page or announcement", (t) => {
  const root = makeTempRepo(t);
  writeLaunchFixture(root, {
    registry: ["seedream-5.5", "new-model", "no-page"],
    routes: { "seedream-5.5": "/seedream-5-5", "new-model": "/new-model" },
    campaigns: [],
  });
  const messages = checkModelLaunchCampaigns(root).map((v) => v.message);
  assert.equal(messages.length, 2);
  assert.match(messages[0] ?? "", /"new-model" is not announced.*href "\/new-model"/);
  assert.match(messages[1] ?? "", /"no-page" has no landing page/);
});

test("checkModelLaunchCampaigns lets a model family share one announced landing page", (t) => {
  const root = makeTempRepo(t);
  writeLaunchFixture(root, {
    registry: ["new-model", "new-model-prime"],
    routes: { "new-model": "/new-model", "new-model-prime": "/new-model" },
  });
  assert.deepEqual(checkModelLaunchCampaigns(root), []);
});

test("checkModelLaunchCampaigns flags a campaign whose link drifts from the landing page", (t) => {
  const root = makeTempRepo(t);
  writeLaunchFixture(root, {
    campaigns: [{ modelId: "new-model", href: "/old-page", startedAt: "2026-12-09" }],
  });
  const messages = checkModelLaunchCampaigns(root).map((v) => v.message);
  assert.equal(messages.length, 2);
  assert.match(messages[1] ?? "", /links to "\/old-page", but its landing page is "\/new-model"/);
});

test("checkLaunchChangelogEntries is skipped where no changelog exists", (t) => {
  const root = makeTempRepo(t);
  writeLaunchFixture(root);
  assert.deepEqual(checkLaunchChangelogEntries(root), []);
});

test("checkLaunchChangelogEntries requires a dated entry that names each launch", (t) => {
  const root = makeTempRepo(t);
  writeLaunchFixture(root);
  const entry = (date: string, title: string) =>
    `export const meta = { version: "v1.0.0", date: "${date}", title: "${title}", titleZh: "" };`;
  writeFixture(
    root,
    "apps/web/marketing/data/changelog-entries/v1-0-0-old.ts",
    entry("2026-11-01", "New Model preview"),
  );
  const [violation] = checkLaunchChangelogEntries(root);
  assert.equal(violation?.rule, "launch-changelog-entry");
  assert.match(violation?.message ?? "", /"New Model" \(2026-12-09\).*on or after 2026-12-02/);

  writeFixture(
    root,
    "apps/web/marketing/data/changelog-entries/v1-1-0-new.ts",
    entry("2026-12-10", "New Model is live"),
  );
  assert.deepEqual(checkLaunchChangelogEntries(root), []);
});
