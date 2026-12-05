import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  checkAllRepoInvariants,
  checkDrizzleJournalParity,
  checkDrizzleTimestamps,
  checkGenerationCorePurity,
  checkHonoAppTypeChain,
  checkMarketingTokenScope,
  checkMediaProcessorImageBoundary,
  checkNoJsonRepair,
  checkNoVertexAi,
  checkPortlessDevScripts,
  checkPromptCraftAndDocRefs,
  checkPublicMainLandmarks,
  checkRouteCreditMutations,
  checkSharedBoundary,
  checkWebIcons,
  checkWebInlineLocaleCopy,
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

test("current repository passes all 15 invariant checks", () => {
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
  writeFixture(root, "apps/api/src/routes/bad.ts", "await db.update(user).set({ credits: 99 });");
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
  writeFixture(
    root,
    "apps/media-processor/src/container/image-processing.ts",
    'import { readR2 } from "../lib/r2";',
  );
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
