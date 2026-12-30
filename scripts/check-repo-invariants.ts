#!/usr/bin/env npx tsx
/**
 * Repo-level mechanical invariant checks converted from unstructured agent docs.
 *
 * Every function is pure or filesystem-scoped and individually unit-tested in
 * `scripts/check-repo-invariants.test.ts`.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { type Expression, parseSync, Visitor } from "oxc-parser";

export interface InvariantViolation {
  rule: string;
  file: string;
  line?: number;
  message: string;
}

const IGNORED_DIRS = new Set([
  "node_modules",
  "dist",
  "build",
  ".git",
  ".turbo",
  ".next",
  ".react-router",
  ".wrangler",
  "coverage",
  ".local",
  ".cindy-worktrees",
]);

const LEGACY_TIMESTAMP_EXEMPTIONS = new Map<string, Set<string>>([
  [
    "apps/api/src/db/schema-agent-runtime.ts",
    // Mirrors @mastra/pg WorkflowsPG.getExportDDL("public") alongside createdAtZ/updatedAtZ.
    new Set(["createdAt", "updatedAt"]),
  ],
]);

const ALLOWED_MARKETING_TOKEN_PREFIXES = [
  "apps/web/marketing/",
  "apps/web/src/site/",
  "apps/web/src/pages/public/",
  "apps/web/src/components/public/",
];

const ALLOWED_MARKETING_TOKEN_FILES = new Set([
  "apps/web/src/marketing.css",
  "apps/web/src/index.css",
  "apps/web/src/components/layout/public-header.tsx",
  "apps/web/src/components/layout/release-launch-bar.tsx",
  "apps/web/src/pages/pricing.tsx",
  "apps/web/src/pages/compare-pricing.tsx",
  "apps/web/src/pages/enterprise.tsx",
]);

const LEGACY_MIDCENTURY_TRANSLATION_ALLOWLIST = new Set([
  "apps/web/src/site/data/locales/tools.zh-CN.ts",
  "apps/web/src/site/data/tool-page-cyanotype-sections.ts",
  "apps/web/src/site/data/tool-page-etching-sections.ts",
  "apps/web/src/site/data/tool-page-linocut-sections.ts",
  "apps/web/src/site/data/tool-page-silkscreen-sections.ts",
  "apps/web/src/site/data/tool-page-standard-sections.ts",
  "apps/web/src/site/data/tool-page-stipple-sections.ts",
  "apps/web/src/site/data/tool-page-woodcut-sections.ts",
]);

function walkFiles(root: string, dir: string, predicate: (relPath: string) => boolean): string[] {
  const fullDir = join(root, dir);
  if (!existsSync(fullDir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(fullDir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...walkFiles(root, rel, predicate));
    } else if (entry.isFile() && predicate(rel)) {
      results.push(rel);
    }
  }
  return results;
}

function readRel(root: string, relPath: string): string {
  return readFileSync(join(root, relPath), "utf8");
}

function lineNumberAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function isNonTestCodeFile(relPath: string): boolean {
  return (
    /\.(?:[cm]?[jt]sx?)$/.test(relPath) &&
    !relPath.includes(".test.") &&
    !relPath.includes(".spec.") &&
    !relPath.endsWith("worker-configuration.d.ts")
  );
}

function findMatchingParen(source: string, openIndex: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = openIndex; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === "\\") {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "(") depth += 1;
    else if (ch === ")") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** 1. Every Drizzle `timestamp(...)` column must set `withTimezone: true`. */
export function checkDrizzleTimestamps(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const files = walkFiles(
    root,
    "apps/api/src/db",
    (rel) => rel.includes("schema") && rel.endsWith(".ts") && !rel.includes(".test."),
  );
  for (const file of files) {
    const content = readRel(root, file);
    const exemptColumns = LEGACY_TIMESTAMP_EXEMPTIONS.get(file);
    for (const match of content.matchAll(/\btimestamp\s*\(/g)) {
      const start = match.index ?? 0;
      const openParen = start + match[0].length - 1;
      const closeParen = findMatchingParen(content, openParen);
      if (closeParen < 0) continue;
      const callArgs = content.slice(openParen + 1, closeParen);
      if (/\bwithTimezone\s*:\s*true\b/.test(callArgs)) continue;
      const colMatch = callArgs.match(/^\s*["']([^"']+)["']/);
      const colName = colMatch?.[1];
      if (colName && exemptColumns?.has(colName)) continue;
      violations.push({
        rule: "drizzle-timestamp-timezone",
        file,
        line: lineNumberAt(content, start),
        message: `timestamp(${colName ? `"${colName}"` : "..."}) must specify { withTimezone: true }`,
      });
    }
  }
  return violations;
}

/** 2. Drizzle SQL migration files and meta journal entries must match 1-to-1. */
export function checkDrizzleJournalParity(root: string): InvariantViolation[] {
  const journalPath = "apps/api/drizzle/meta/_journal.json";
  if (!existsSync(join(root, journalPath))) return [];
  const violations: InvariantViolation[] = [];
  const journal = JSON.parse(readRel(root, journalPath)) as {
    entries?: Array<{ tag?: string }>;
  };
  const journalTags = new Set(
    (journal.entries ?? []).map((entry) => entry.tag).filter((t): t is string => Boolean(t)),
  );
  const sqlTags = new Set(
    walkFiles(root, "apps/api/drizzle", (rel) => rel.endsWith(".sql")).map((rel) =>
      rel.replace(/^apps\/api\/drizzle\//, "").replace(/\.sql$/, ""),
    ),
  );
  for (const sqlTag of sqlTags) {
    if (!journalTags.has(sqlTag)) {
      violations.push({
        rule: "drizzle-journal-parity",
        file: `apps/api/drizzle/${sqlTag}.sql`,
        message: `Migration SQL "${sqlTag}" is missing from ${journalPath}`,
      });
    }
  }
  for (const tag of journalTags) {
    if (!sqlTags.has(tag)) {
      violations.push({
        rule: "drizzle-journal-parity",
        file: journalPath,
        message: `Journal entry "${tag}" has no matching SQL file in apps/api/drizzle/`,
      });
    }
  }
  return violations;
}

/** 3. Production routes must never mutate `user` balance fields directly outside domain services. */
export function checkRouteCreditMutations(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const files = walkFiles(root, "apps/api/src/routes", isNonTestCodeFile);
  for (const file of files) {
    if (file === "apps/api/src/routes/dev.ts") continue;
    const content = stripComments(readRel(root, file));
    for (const match of content.matchAll(/\.update\(\s*(?:schema\.)?user\s*\)\s*\.set\s*\(/g)) {
      const start = match.index ?? 0;
      const openParen = start + match[0].length - 1;
      const closeParen = findMatchingParen(content, openParen);
      if (closeParen < 0) continue;
      const setArgs = content.slice(openParen + 1, closeParen);
      if (
        /\b(?:balanceMicroUsd|credits|dailyBalance|subscriptionBalance|permanentBalance)\b/.test(
          setArgs,
        )
      ) {
        violations.push({
          rule: "no-route-credit-mutations",
          file,
          line: lineNumberAt(content, start),
          message:
            "Routes must not mutate user balance fields directly; use apps/api/src/lib/balance-service.ts",
        });
      }
    }
  }
  return violations;
}

/** 4. `apps/api/src/index.ts` must keep one chained Hono expression and export `AppType`. */
export function checkHonoAppTypeChain(root: string): InvariantViolation[] {
  const indexPath = "apps/api/src/index.ts";
  if (!existsSync(join(root, indexPath))) return [];
  const content = readRel(root, indexPath);
  const violations: InvariantViolation[] = [];
  if (!/export\s+type\s+AppType\s*=\s*typeof\s+app\b/.test(content)) {
    violations.push({
      rule: "hono-apptype-chain",
      file: indexPath,
      message: "Must export `export type AppType = typeof app` for frontend RPC inference",
    });
  }
  for (const match of content.matchAll(/^\s*app\.route\s*\(/gm)) {
    violations.push({
      rule: "hono-apptype-chain",
      file: indexPath,
      line: lineNumberAt(content, match.index ?? 0),
      message:
        "Do not break Hono RPC inference with standalone `app.route(...)`; chain `.route(...)` on `const app = baseApp`",
    });
  }
  return violations;
}

/** 5. Google Vertex AI has been removed; forbid reintroducing Vertex dependencies/services. */
export function checkNoVertexAi(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const pattern = /@google-cloud\/vertexai|GOOGLE_VERTEX|vertex-ai\.service/;
  for (const base of ["apps", "packages"]) {
    const files = walkFiles(
      root,
      base,
      (rel) => isNonTestCodeFile(rel) || rel.endsWith("/package.json"),
    );
    for (const file of files) {
      const content = readRel(root, file);
      const match = content.match(pattern);
      if (match) {
        violations.push({
          rule: "no-vertex-ai",
          file,
          line: lineNumberAt(content, match.index ?? 0),
          message: `Forbidden Vertex AI reference (${match[0]}); route generation through fal.ai/APIMart`,
        });
      }
    }
  }
  return violations;
}

/** 6. Never introduce JSON repair packages or helpers as a correctness hack. */
export function checkNoJsonRepair(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const pattern = /\bjsonrepair\b|json-repair|\brepairJson\b/;
  for (const base of ["apps", "packages"]) {
    const files = walkFiles(
      root,
      base,
      (rel) => isNonTestCodeFile(rel) || rel.endsWith("/package.json"),
    );
    for (const file of files) {
      const content = readRel(root, file);
      const match = content.match(pattern);
      if (match) {
        violations.push({
          rule: "no-json-repair",
          file,
          line: lineNumberAt(content, match.index ?? 0),
          message: `Forbidden JSON repair hack (${match[0]}); preserve native tool calling & structured output`,
        });
      }
    }
  }
  return violations;
}

/** 7. `packages/generation-core` must stay platform-independent (no DB, Node, CF, or browser imports). */
export function checkGenerationCorePurity(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const files = walkFiles(root, "packages/generation-core/src", isNonTestCodeFile);
  const forbiddenImport = /from\s+["'](?:node:|@repo\/api|@repo\/web|cloudflare:|drizzle-orm|pg\b)/;
  const browserGlobal = /\b(?:window|document)\b/;
  for (const file of files) {
    const code = stripComments(readRel(root, file));
    const importMatch = code.match(forbiddenImport);
    if (importMatch) {
      violations.push({
        rule: "generation-core-purity",
        file,
        line: lineNumberAt(code, importMatch.index ?? 0),
        message:
          "packages/generation-core must not import Node, API, Web, Cloudflare, or DB modules",
      });
    }
    const browserMatch = code.match(browserGlobal);
    if (browserMatch) {
      violations.push({
        rule: "generation-core-purity",
        file,
        line: lineNumberAt(code, browserMatch.index ?? 0),
        message: `packages/generation-core must not reference browser global \`${browserMatch[0]}\``,
      });
    }
  }
  return violations;
}

/** 8. `packages/shared` must not import app-specific server/UI frameworks. */
export function checkSharedBoundary(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const files = walkFiles(root, "packages/shared/src", isNonTestCodeFile);
  const forbiddenImport =
    /from\s+["'](?:@repo\/api|@repo\/web|react\b|tldraw\b|hono\b|drizzle-orm)/;
  for (const file of files) {
    const code = stripComments(readRel(root, file));
    const match = code.match(forbiddenImport);
    if (match) {
      violations.push({
        rule: "shared-boundary",
        file,
        line: lineNumberAt(code, match.index ?? 0),
        message: "packages/shared must not import app-specific runtime or UI frameworks",
      });
    }
  }
  return violations;
}

/** 9. `apps/api/src/lib/image-processing.ts` must remain storage/task/Worker-free. */
export function checkMediaProcessorImageBoundary(root: string): InvariantViolation[] {
  const target = "apps/api/src/lib/image-processing.ts";
  if (!existsSync(join(root, target))) return [];
  const code = stripComments(readRel(root, target));
  const forbidden =
    /from\s+["'](?:cloudflare:|drizzle-orm|@repo\/api|[^"']*(?:r2|storage|task|wrangler))/;
  const match = code.match(forbidden);
  if (!match) return [];
  return [
    {
      rule: "media-processor-image-boundary",
      file: target,
      line: lineNumberAt(code, match.index ?? 0),
      message: "image-processing export must not depend on storage, task state, or Worker bindings",
    },
  ];
}

/** 10. HTTP dev scripts must route through Portless without PORTLESS=0. */
export function checkPortlessDevScripts(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  for (const pkgPath of [
    "apps/api/package.json",
    "apps/web/package.json",
    "apps/generation-runtime/package.json",
  ]) {
    if (!existsSync(join(root, pkgPath))) continue;
    const pkg = JSON.parse(readRel(root, pkgPath)) as { scripts?: { dev?: string } };
    const devScript = pkg.scripts?.dev ?? "";
    if (!devScript.includes("portless run --name ") || /\bPORTLESS=0\b/.test(devScript)) {
      violations.push({
        rule: "portless-dev-scripts",
        file: pkgPath,
        message: `scripts.dev must invoke \`portless run --name ...\` without PORTLESS=0 (got: "${devScript}")`,
      });
    }
  }
  return violations;
}

/** 11. Web icons must use @phosphor-icons/react or @lobehub/icons, never lucide. */
export function checkWebIcons(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const files = walkFiles(
    root,
    "apps/web",
    (rel) => isNonTestCodeFile(rel) || rel.endsWith("/package.json"),
  );
  for (const file of files) {
    const content = readRel(root, file);
    const match = content.match(/(?:lucide-react|@lucide\/)/);
    if (match) {
      violations.push({
        rule: "web-phosphor-icons",
        file,
        line: lineNumberAt(content, match.index ?? 0),
        message: "Use @phosphor-icons/react instead of lucide",
      });
    }
  }
  return violations;
}

/** 12. Forbid inline `language === "zh-CN" ? ...` copy ternaries in apps/web/src. */
export function checkWebInlineLocaleCopy(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const files = walkFiles(root, "apps/web/src", isNonTestCodeFile);
  for (const file of files) {
    const lines = readRel(root, file).split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      if (!/\b(?:language|resolvedLanguage)\s*===\s*["']zh(?:-CN)?["']\s*\?/.test(lines[i])) {
        continue;
      }
      const window = lines.slice(i, i + 3).join(" ");
      if (/["']zh-CN["']\s*:\s*["']en(?:-US)?["']/.test(window)) continue;
      violations.push({
        rule: "web-no-inline-zh-ternary",
        file,
        line: i + 1,
        message:
          "Use `useTranslation()` locale keys instead of inline `language === 'zh-CN' ? ...` copy",
      });
    }
  }
  return violations;
}

function isMarketingTokenAllowedFile(relPath: string): boolean {
  if (ALLOWED_MARKETING_TOKEN_FILES.has(relPath)) return true;
  return ALLOWED_MARKETING_TOKEN_PREFIXES.some((prefix) => relPath.startsWith(prefix));
}

/** 13. Keep `.marketing` accent tokens out of app/Void workspace UI. */
export function checkMarketingTokenScope(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const files = walkFiles(
    root,
    "apps/web",
    (rel) => (isNonTestCodeFile(rel) || rel.endsWith(".css")) && !isMarketingTokenAllowedFile(rel),
  );
  const pattern = /(?:text|bg|border)-marketing-|--marketing-/;
  for (const file of files) {
    const content = readRel(root, file);
    const match = content.match(pattern);
    if (match) {
      violations.push({
        rule: "marketing-token-scope",
        file,
        line: lineNumberAt(content, match.index ?? 0),
        message: `Marketing accent token \`${match[0]}\` must not be used inside the workspace Void theme`,
      });
    }
  }
  return violations;
}

/** 14. Public pages using `<PublicHeader` must define `id="main-content"` + `tabIndex={-1}`. */
export function checkPublicMainLandmarks(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const files = [
    ...walkFiles(
      root,
      "apps/web/src/pages/public",
      (rel) => rel.endsWith(".tsx") && !rel.includes(".test."),
    ),
    ...walkFiles(
      root,
      "apps/web/marketing",
      (rel) => rel.endsWith(".tsx") && !rel.includes(".test."),
    ),
    ...walkFiles(
      root,
      "apps/web/src/site",
      (rel) => rel.endsWith(".tsx") && !rel.includes(".test."),
    ),
  ];
  for (const file of files) {
    if (file.endsWith("PublicHeader.tsx")) continue;
    const content = readRel(root, file);
    if (!content.includes("<PublicHeader")) continue;
    if (!content.includes('id="main-content"') || !/tabIndex=\{-1\}/.test(content)) {
      violations.push({
        rule: "public-main-landmark",
        file,
        message:
          'Pages rendering `<PublicHeader` must include `id="main-content"` and `tabIndex={-1}` for skip-link accessibility',
      });
    }
  }
  return violations;
}

/** 15. Prompt-craft anti-slop / translation hygiene and agent-doc reference integrity. */
export function checkPromptCraftAndDocRefs(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];

  const promptSources = [
    "apps/api/src/routes/agent/skill-registry.ts",
    "apps/api/src/routes/marketing-tools/internal-prompts.ts",
    ...walkFiles(
      root,
      "apps/api/src/routes/marketing-tools",
      (rel) => /recipe.*\.ts$/.test(rel) && !rel.includes(".test."),
    ),
  ].filter((rel) => existsSync(join(root, rel)));

  const bannedPromptPatterns: Array<{ pattern: RegExp; reason: string }> = [
    { pattern: /trending on artstation/i, reason: "empty 2023 quality filler" },
    {
      pattern: /\b8k\b[^.\n]{0,40}\bmasterpiece\b|\bmasterpiece\b[^.\n]{0,40}\b8k\b/i,
      reason: "empty 8k/masterpiece quality filler",
    },
    {
      pattern: /\bStudio Ghibli\b|\blike Pixar\b|\bBlender Cycles\b/i,
      reason: "named studio/franchise reference",
    },
    {
      pattern: /\bno skincare\b|\bno droppers\b|\bno paper crafts\b/i,
      reason: "QA test-fixture exclusion leak",
    },
  ];

  for (const file of promptSources) {
    const content = readRel(root, file);
    for (const { pattern, reason } of bannedPromptPatterns) {
      const match = content.match(pattern);
      if (match) {
        violations.push({
          rule: "prompt-craft-hygiene",
          file,
          line: lineNumberAt(content, match.index ?? 0),
          message: `Forbidden prompt-craft phrase "${match[0]}" (${reason})`,
        });
      }
    }
  }

  const marketingDataFiles = ["apps/web/marketing/data", "apps/web/src/site/data"].flatMap((dir) =>
    walkFiles(
      root,
      dir,
      (rel) =>
        /\.(?:ts|tsx)$/.test(rel) &&
        !rel.includes(".test.") &&
        rel !== "apps/web/src/site/data/archive-prompts.generated.ts" &&
        !LEGACY_MIDCENTURY_TRANSLATION_ALLOWLIST.has(rel),
    ),
  );
  for (const file of marketingDataFiles) {
    const content = readRel(root, file);
    const match = content.match(/中世纪/);
    if (match) {
      violations.push({
        rule: "cjk-midcentury-terminology",
        file,
        line: lineNumberAt(content, match.index ?? 0),
        message: 'Do not translate "mid-century" as "中世纪"; use "二十世纪中叶" or "50年代复古"',
      });
    }
  }

  const readScripts = (pkgFile: string): string[] => {
    if (!existsSync(pkgFile)) return [];
    const parsed = JSON.parse(readFileSync(pkgFile, "utf8")) as {
      scripts?: Record<string, string>;
    };
    return Object.keys(parsed.scripts ?? {});
  };
  const rootPkgPath = join(root, "package.json");
  const rootScripts = new Set(readScripts(rootPkgPath));
  const scriptsForDoc = (docRelPath: string): Set<string> => {
    const allowed = new Set(rootScripts);
    let currentDir = dirname(join(root, docRelPath));
    const resolvedRoot = resolve(root);
    while (currentDir.startsWith(resolvedRoot)) {
      for (const name of readScripts(join(currentDir, "package.json"))) {
        allowed.add(name);
      }
      if (currentDir === resolvedRoot) break;
      currentDir = dirname(currentDir);
    }
    return allowed;
  };

  const agentDocFiles = walkFiles(root, "", (rel) => {
    if (rel.startsWith("docs/archive/") || rel.startsWith("docs/i18n/")) return false;
    return (
      rel === "AGENTS.md" ||
      rel === "CLAUDE.md" ||
      rel.endsWith("/AGENTS.md") ||
      rel.endsWith("/CLAUDE.md") ||
      (rel.startsWith(".agents/skills/") && rel.endsWith("/SKILL.md")) ||
      rel === "docs/UI_COMPONENT_GUIDELINES.md"
    );
  });

  for (const file of agentDocFiles) {
    const content = readRel(root, file);
    const docDir = dirname(join(root, file));
    for (const match of content.matchAll(/\[[^\]]+\]\(([^)#\s]+)(?:#[^)\s]*)?\)/g)) {
      const target = match[1];
      if (/^(?:https?:|mailto:|file:)/.test(target)) continue;
      if (!existsSync(resolve(docDir, target)) && !existsSync(resolve(root, target))) {
        violations.push({
          rule: "agent-doc-broken-link",
          file,
          line: lineNumberAt(content, match.index ?? 0),
          message: `Broken relative doc link: ${target}`,
        });
      }
    }
    const knownScripts = scriptsForDoc(file);
    if (knownScripts.size > 0) {
      for (const match of content.matchAll(/\bpnpm\s+([a-z0-9-]+:[a-z0-9:-]+)/g)) {
        const script = match[1];
        if (!knownScripts.has(script)) {
          violations.push({
            rule: "agent-doc-missing-script",
            file,
            line: lineNumberAt(content, match.index ?? 0),
            message: `Referenced script \`pnpm ${script}\` does not exist in package.json`,
          });
        }
      }
    }
    for (const match of content.matchAll(/`((?:apps|packages|scripts)\/[A-Za-z0-9_./-]+)`/g)) {
      const candidate = match[1].replace(/\/+$/, "");
      if (!candidate || candidate.includes("*") || candidate.includes("...")) continue;
      if (!existsSync(join(root, candidate))) {
        violations.push({
          rule: "agent-doc-missing-path",
          file,
          line: lineNumberAt(content, match.index ?? 0),
          message: `Referenced repo path \`${match[1]}\` does not exist`,
        });
      }
    }
  }

  return violations;
}

const PAYWALL_ERROR_STATUS: Record<string, number> = {
  INSUFFICIENT_BALANCE: 402,
  INSUFFICIENT_CREDITS: 402,
  PAYMENT_REQUIRED: 402,
  SUBSCRIPTION_REQUIRED: 402,
  LIMIT_REACHED: 402,
};

/** 16. Paywall error codes keep the HTTP status the web paywall flow expects. */
export function checkPaywallErrorStatus(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const codes = Object.keys(PAYWALL_ERROR_STATUS).join("|");
  const patterns = [
    new RegExp(`\\berr\\(\\s*c\\s*,\\s*(\\d{3})\\s*,[^;]*?(?:"|ERROR_CODES\\.)(${codes})\\b`, "g"),
    new RegExp(
      `new\\s+GenerationTaskSubmissionError\\(\\s*[^,]+,\\s*(\\d{3})\\s*,\\s*(?:ERROR_CODES\\.)?"?(${codes})\\b`,
      "g",
    ),
  ];
  for (const file of walkFiles(root, "apps/api/src", isNonTestCodeFile)) {
    const content = stripComments(readRel(root, file));
    for (const pattern of patterns) {
      for (const match of content.matchAll(pattern)) {
        const status = Number(match[1]);
        const code = match[2] as keyof typeof PAYWALL_ERROR_STATUS;
        if (status !== PAYWALL_ERROR_STATUS[code]) {
          violations.push({
            rule: "paywall-error-status",
            file,
            line: lineNumberAt(content, match.index ?? 0),
            message: `${code} must use HTTP ${PAYWALL_ERROR_STATUS[code]}, not ${status}`,
          });
        }
      }
    }
  }
  return violations;
}

/** 17. zh-CN locale copy must not use legacy 积分 terminology. */
export function checkZhCreditsTerminology(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  for (const file of walkFiles(root, "apps/web/src/locales/zh-CN", (rel) => /\.ts$/.test(rel))) {
    const content = readRel(root, file);
    const matches = [...content.matchAll(/积分/g)];
    if (matches.length) {
      violations.push({
        rule: "zh-credits-terminology",
        file,
        line: lineNumberAt(content, matches[0]?.index ?? 0),
        message: `Do not use legacy "积分" terminology in zh-CN copy; found ${matches.length} "积分"`,
      });
    }
  }
  return violations;
}

// Packages tested with vitest. CI maps a changed `foo.ts` to `foo.test.ts` or `foo-*.test.ts`;
// without that file the API selector falls back to every spec that imports it, which for a core
// module is hundreds of database specs. Beyond CI cost, a new logic file is a new behaviour, and its
// spec is where that behaviour is written down.
const FOCUSED_TEST_ROOTS = [
  "apps/api/src/",
  "apps/generation-runtime/src/",
  "apps/worker/src/",
  "packages/generation-core/src/",
  "packages/shared/src/",
];

// Front-end logic (lib, hooks, stores, helpers beside components) is held to the same rule. JSX
// components and pages are verified by behaviour tests and PR screenshots instead, and copy,
// routing and env wiring carry no logic of their own.
const WEB_ROOT = "apps/web/src/";
const WEB_EXEMPT =
  /^apps\/web\/src\/(?:locales|i18n|assets)\/|^apps\/web\/src\/(?:routes|env|root|entry\.client)\.ts$/;

// Declarations and wiring carry no logic of their own to test.
function needsFocusedTest(relPath: string): boolean {
  const web = relPath.startsWith(WEB_ROOT);
  if (!web && !FOCUSED_TEST_ROOTS.some((root) => relPath.startsWith(root))) return false;
  if (web && (!relPath.endsWith(".ts") || WEB_EXEMPT.test(relPath))) return false;
  if (!/\.(?:ts|tsx|mts)$/.test(relPath) || /\.test\.(?:ts|tsx|mts)$/.test(relPath)) return false;
  const name = basename(relPath);
  if (name.endsWith(".d.ts") || /^(?:index|types|constants)\.(?:ts|tsx|mts)$/.test(name))
    return false;
  if (/(?:^|\/)(?:test|__tests__|fixtures)\//.test(relPath)) return false;
  if (/\.test-[\w-]+\.(?:ts|tsx|mts)$|(?:test-helpers|test-setup|test-support)/.test(name))
    return false;
  if (/(?:^|\/)db\/schema[\w-]*\.ts$/.test(relPath)) return false;
  return true;
}

/**
 * 18. A newly added logic source file ships with a focused spec beside it (`foo.test.ts`,
 * `foo-*.test.ts`, or the same in `__tests__/`). Only additions are checked; existing files are not.
 */
export function checkNewSourcesHaveFocusedTests(
  root: string,
  addedFiles: readonly string[],
): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  for (const file of addedFiles) {
    if (!needsFocusedTest(file) || !existsSync(join(root, file))) continue;
    const directory = dirname(file);
    const stem = basename(file).replace(/\.(?:ts|tsx|mts)$/, "");
    const hasFocusedTest = [directory, `${directory}/__tests__`].some((candidate) => {
      const full = join(root, candidate);
      if (!existsSync(full)) return false;
      return readdirSync(full).some(
        (entry) =>
          /\.test\.(?:ts|tsx|mts)$/.test(entry) &&
          (entry.startsWith(`${stem}.`) || entry.startsWith(`${stem}-`)),
      );
    });
    if (!hasFocusedTest) {
      violations.push({
        rule: "new-source-focused-test",
        file,
        message: `new source file needs ${stem}.test.ts beside it; without it CI runs every spec that imports this file`,
      });
    }
  }
  return violations;
}

/**
 * Files this change adds. In CI: committed additions since CI_BASE_SHA. Locally (pre-commit): the
 * branch's committed additions since its merge base with origin/main plus what is staged now, so an
 * unrelated untracked scratch file never blocks a commit.
 */
export function addedFilesSinceBase(root: string, env: NodeJS.ProcessEnv = process.env): string[] {
  const git = (args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  try {
    const ciBase = env.CI_BASE_SHA?.trim();
    const base = ciBase || git(["merge-base", "origin/main", "HEAD"]).trim();
    if (!base || /^0+$/.test(base)) return [];
    const range = ciBase ? [base, "HEAD"] : ["--cached", base];
    // A moved file is not new source, so detect renames instead of listing them as additions.
    const added = git(["diff", "--name-only", "--find-renames", "--diff-filter=A", "-z", ...range]);
    return added.split("\0").filter(Boolean);
  } catch {
    // No comparison base (shallow clone without origin/main): nothing is known to be new.
    return [];
  }
}

const PERSISTENT_CANVAS_CHROME_FILES = [
  "apps/web/src/components/canvas/canvas-rail-toolbar.tsx",
  "apps/web/src/components/canvas/canvas-navigation-panel.tsx",
  "apps/web/src/components/canvas/canvas-top-bar.tsx",
  "apps/web/src/components/canvas/canvas-page-tabs.tsx",
  "apps/web/src/components/canvas/canvas-right-drawer.tsx",
  "apps/web/src/components/canvas/canvas-resource-drawer.tsx",
  "apps/web/src/components/canvas/canvas-project-menu.tsx",
  "apps/web/src/components/canvas/chat-panel.tsx",
];

/** 19. Primary buttons (`bg-primary`) must pair with `text-primary-foreground`, never `text-white`. */
export function checkPrimaryForegroundContrast(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const files = walkFiles(root, "apps/web/src", isNonTestCodeFile);
  for (const file of files) {
    const lines = readRel(root, file).split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (
        /(?:^|[\s"'`])bg-primary(?:\/[0-9]+)?(?=[\s"'`]|$)/.test(line) &&
        /(?:^|[\s"'`])text-white(?:\/[0-9]+)?(?=[\s"'`]|$)/.test(line)
      ) {
        violations.push({
          rule: "primary-foreground-contrast",
          file,
          line: i + 1,
          message:
            "Use `text-primary-foreground`, not `text-white`, on `bg-primary` (brand yellow Void theme)",
        });
      }
    }
  }
  return violations;
}

/** 20. Persistent canvas workspace chrome must not expose `role="toolbar"`. */
export function checkCanvasPersistentChromeRoles(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  for (const file of PERSISTENT_CANVAS_CHROME_FILES) {
    if (!existsSync(join(root, file))) continue;
    const code = stripComments(readRel(root, file));
    const match = code.match(/\brole\s*=\s*["']toolbar["']/);
    if (match) {
      violations.push({
        rule: "canvas-persistent-chrome-role",
        file,
        line: lineNumberAt(code, match.index ?? 0),
        message:
          'Persistent canvas chrome must use `<nav>` or `role="region"`, reserving `role="toolbar"` for transient selection toolbars',
      });
    }
  }
  return violations;
}

/** 21. Never pair `Shimmer` with a spinner in the same workspace component. */
export function checkNoSpinnerWithShimmer(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const files = walkFiles(
    root,
    "apps/web/src",
    (rel) =>
      rel.endsWith(".tsx") &&
      !rel.includes(".test.") &&
      !rel.includes(".spec.") &&
      rel !== "apps/web/src/components/ui/shimmer.tsx",
  );
  const spinnerPattern = /\b(?:BerryOrbit|animate-spin|CircleNotch(?:Icon)?|Spinner(?:Icon)?)\b/;
  for (const file of files) {
    const code = stripComments(readRel(root, file));
    const shimmerMatch = code.match(/<Shimmer\b/);
    if (!shimmerMatch) continue;
    const spinnerMatch = code.match(spinnerPattern);
    if (spinnerMatch) {
      violations.push({
        rule: "no-spinner-with-shimmer",
        file,
        line: lineNumberAt(code, spinnerMatch.index ?? 0),
        message:
          "Do not pair Shimmer with a spinner (BerryOrbit / animate-spin / Spinner) in the same component",
      });
    }
  }
  return violations;
}

const HTTP_ROUTE_METHODS = new Set(["get", "post", "put", "patch", "delete"]);

const DIRECT_PAID_PROVIDER_CALLEES = new Set([
  "getFalClient",
  "createFalClient",
  "subscribeTtsAudio",
  "createDefaultFlowAiExecutor",
  "createAgentModelAdapter",
  "createMastraModel",
  "resolveLlmProvider",
  "generateText",
  "streamText",
  "generateObject",
  "streamObject",
  "runMarketingToolImageGeneration",
  "reviewPrivateAvatar",
  "parseBrandManualBytes",
  "continueAgentQuestion",
  "OpenAI",
  "Anthropic",
]);

const DIRECT_PAID_AISERVICE_METHODS = new Set([
  "generateImage",
  "generateVideo",
  "inpaintImage",
  "upscaleImage",
  "removeBackground",
  "decomposeImage",
  "angleImage",
  "expandImage",
  "vectorizeImage",
  "editVideo",
]);

const PAID_PROVIDER_IMPORT_MODULES = [
  /^@fal-ai\//,
  /^replicate$/,
  /apimart/,
  /^openai$/,
  /^@anthropic-ai\/sdk$/,
  /^ai$/,
];

const BILLING_GUARD_CALLEES = new Set([
  "isAgentRunBalanceBlocked",
  "admitTtsRequest",
  "isBalanceBlocked",
  "spendBalanceDirect",
  "chargeUsageAllowingNegative",
  "hasAvailableBalance",
  "chargeBrandManualExtraction",
  "reserveBalance",
  "reserveForTask",
  "getBalanceMicroUsd",
]);

const RATE_LIMIT_GUARD_CALLEES = new Set([
  "checkAIRateLimit",
  "checkRateLimit",
  "admitTtsRequest",
  "agentChatRateLimit",
  "admitAgentTurn",
  "answerAgentQuestion",
]);

function isBilledTaskSubmissionCallee(name: string): boolean {
  return (
    name === "submitGenerationTask" ||
    name === "retryGenerationTasks" ||
    /^submitMarketingTool\w*$/.test(name)
  );
}

interface RouteAstNode {
  start: number;
  end: number;
}

function unwrapChainAndTypeCast(node: unknown): Record<string, unknown> | null {
  let current = node as Record<string, unknown> | null | undefined;
  while (current && typeof current === "object") {
    if (
      current.type === "ChainExpression" ||
      current.type === "ParenthesizedExpression" ||
      current.type === "TSAsExpression" ||
      current.type === "TSTypeAssertion" ||
      current.type === "TSNonNullExpression"
    ) {
      current = current.expression as Record<string, unknown> | null | undefined;
      continue;
    }
    return current;
  }
  return null;
}

function collectReceiverSymbols(expr: unknown, out: Set<string>): void {
  const node = unwrapChainAndTypeCast(expr);
  if (!node) return;
  if (node.type === "Identifier" && typeof node.name === "string") {
    out.add(node.name);
    return;
  }
  if (node.type === "MemberExpression") {
    const prop = node.property as Record<string, unknown> | undefined;
    if (node.computed === false && prop?.type === "Identifier" && typeof prop.name === "string") {
      out.add(prop.name);
    } else if (
      node.computed === true &&
      prop?.type === "Literal" &&
      typeof prop.value === "string"
    ) {
      out.add(prop.value);
    }
    collectReceiverSymbols(node.object, out);
    return;
  }
  if (node.type === "CallExpression") {
    collectReceiverSymbols(node.callee, out);
    const innerCallee = unwrapChainAndTypeCast(node.callee);
    const args = Array.isArray(node.arguments) ? node.arguments : [];
    const innerProp = innerCallee?.property as Record<string, unknown> | undefined;
    if (
      innerCallee?.type === "MemberExpression" &&
      innerProp?.type === "Identifier" &&
      innerProp.name === "get" &&
      args[0]?.type === "Literal" &&
      typeof (args[0] as Record<string, unknown>).value === "string"
    ) {
      out.add((args[0] as Record<string, unknown>).value as string);
    }
  }
}

function collectIdentifiers(node: unknown, out: Set<string>): void {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectIdentifiers(item, out);
    return;
  }
  const rec = node as Record<string, unknown>;
  if (rec.type === "Identifier" && typeof rec.name === "string") {
    out.add(rec.name);
    return;
  }
  for (const [key, value] of Object.entries(rec)) {
    if (key === "type" || key === "start" || key === "end") continue;
    if (value && typeof value === "object") collectIdentifiers(value, out);
  }
}

/** 22. Public/user-facing Hono route handlers calling paid upstream AI providers must enforce billing and rate-limit guards. */
export function checkPaidProviderRoutesGuarded(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const files = walkFiles(
    root,
    "apps/api/src/routes",
    (rel) => isNonTestCodeFile(rel) && rel.endsWith(".ts"),
  );
  for (const file of files) {
    const name = basename(file);
    if (
      name.startsWith("admin") ||
      file.startsWith("apps/api/src/routes/admin/") ||
      file === "apps/api/src/routes/dev.ts" ||
      /\.(?:test-(?:helpers|support|setup)|fixture)\.ts$/.test(name)
    ) {
      continue;
    }
    const source = readRel(root, file);
    const parsed = parseSync(file, source);
    if (parsed.errors.length) throw new SyntaxError(`${file}: ${parsed.errors[0].message}`);

    const providerImports = new Set<string>();
    const localFuncs = new Map<string, RouteAstNode[]>();
    const varAliases = new Map<string, Set<string>>();
    const allCalls: {
      start: number;
      end: number;
      calleeNames: string[];
      memberProp: string | null;
      memberChainIds: string[];
      text: string;
    }[] = [];
    const referencedIds: { name: string; pos: number }[] = [];
    const routeRegistrations: {
      handlerSpans: RouteAstNode[];
      handlerFnNames: string[];
      routeStart: number;
    }[] = [];

    const addLocalFunc = (fnName: string, span: RouteAstNode) => {
      const list = localFuncs.get(fnName);
      if (list) list.push(span);
      else localFuncs.set(fnName, [span]);
    };

    const extractCalleeNames = (rawCallee: Record<string, unknown> | undefined | null) => {
      const calleeNames: string[] = [];
      let memberProp: string | null = null;
      const memberChain = new Set<string>();
      const callee = unwrapChainAndTypeCast(rawCallee);
      if (!callee) return { calleeNames, memberProp, memberChainIds: [] as string[] };
      if (callee.type === "Identifier" && typeof callee.name === "string") {
        calleeNames.push(callee.name);
      } else if (
        callee.type === "MemberExpression" &&
        callee.property &&
        typeof (callee.property as Record<string, unknown>).name === "string"
      ) {
        memberProp = (callee.property as Record<string, unknown>).name as string;
        collectReceiverSymbols(callee.object, memberChain);
      }
      return { calleeNames, memberProp, memberChainIds: [...memberChain] };
    };

    new Visitor({
      ImportDeclaration(node) {
        if (node.importKind === "type") return;
        const mod = node.source.value;
        if (!PAID_PROVIDER_IMPORT_MODULES.some((pattern) => pattern.test(mod))) return;
        for (const spec of node.specifiers) {
          if (spec.type === "ImportSpecifier" && spec.importKind === "type") continue;
          providerImports.add(spec.local.name);
        }
      },
      FunctionDeclaration(node) {
        if (node.id && node.body) {
          addLocalFunc(node.id.name, { start: node.body.start, end: node.body.end });
        }
      },
      VariableDeclarator(node) {
        if (!node.init) return;
        if (node.id.type === "ObjectPattern") {
          const rhsIds = new Set<string>();
          collectIdentifiers(node.init, rhsIds);
          for (const prop of node.id.properties) {
            if (prop.type === "Property" && prop.value.type === "Identifier") {
              const aliasSet = new Set<string>(rhsIds);
              if (prop.key.type === "Identifier") aliasSet.add(prop.key.name);
              varAliases.set(prop.value.name, aliasSet);
            }
          }
          return;
        }
        if (node.id.type !== "Identifier") return;
        if (
          node.init.type === "ArrowFunctionExpression" ||
          node.init.type === "FunctionExpression"
        ) {
          addLocalFunc(node.id.name, { start: node.init.start, end: node.init.end });
          return;
        }
        const rhsIds = new Set<string>();
        collectIdentifiers(node.init, rhsIds);
        if (rhsIds.size > 0) varAliases.set(node.id.name, rhsIds);
      },
      Identifier(node) {
        referencedIds.push({ name: node.name, pos: node.start });
      },
      NewExpression(node) {
        const info = extractCalleeNames(node.callee as unknown as Record<string, unknown>);
        allCalls.push({
          start: node.start,
          end: node.end,
          ...info,
          text: source.slice(node.callee.start, node.callee.end),
        });
      },
      CallExpression(call) {
        const info = extractCalleeNames(call.callee as unknown as Record<string, unknown>);
        allCalls.push({
          start: call.start,
          end: call.end,
          ...info,
          text: source.slice(call.callee.start, call.callee.end),
        });
        if (
          info.memberProp &&
          HTTP_ROUTE_METHODS.has(info.memberProp) &&
          call.arguments.length >= 2 &&
          (call.arguments[0]?.type === "Literal" || call.arguments[0]?.type === "TemplateLiteral")
        ) {
          const handlerSpans: RouteAstNode[] = [];
          const handlerFnNames: string[] = [];
          for (const arg of call.arguments.slice(1)) {
            if (arg.type === "ArrowFunctionExpression" || arg.type === "FunctionExpression") {
              handlerSpans.push({ start: arg.start, end: arg.end });
            } else if (arg.type === "Identifier") {
              handlerFnNames.push(arg.name);
            }
          }
          if (handlerSpans.length > 0 || handlerFnNames.length > 0) {
            routeRegistrations.push({ handlerSpans, handlerFnNames, routeStart: call.start });
          }
        }
      },
    }).visit(parsed.program);

    const resolveAliasClosure = (initialNames: string[]): Set<string> => {
      const seen = new Set<string>(initialNames);
      const queue = [...initialNames];
      while (queue.length > 0) {
        const current = queue.pop()!;
        for (const next of varAliases.get(current) ?? []) {
          if (!seen.has(next)) {
            seen.add(next);
            queue.push(next);
          }
        }
      }
      return seen;
    };

    const isPaidProviderTarget = (call: (typeof allCalls)[number]): boolean => {
      if (call.memberChainIds.length > 0) {
        const objClosure = resolveAliasClosure(call.memberChainIds);
        if (
          call.memberProp &&
          DIRECT_PAID_AISERVICE_METHODS.has(call.memberProp) &&
          objClosure.has("aiService")
        ) {
          return true;
        }
        for (const sym of objClosure) {
          if (DIRECT_PAID_PROVIDER_CALLEES.has(sym) || providerImports.has(sym)) return true;
        }
      }
      const names = resolveAliasClosure(call.calleeNames);
      for (const sym of names) {
        if (DIRECT_PAID_PROVIDER_CALLEES.has(sym) || providerImports.has(sym)) return true;
      }
      return false;
    };

    const isBilledTaskTarget = (call: (typeof allCalls)[number]): boolean => {
      for (const sym of resolveAliasClosure(call.calleeNames)) {
        if (isBilledTaskSubmissionCallee(sym)) return true;
      }
      return false;
    };

    const isBillingGuardTarget = (call: (typeof allCalls)[number]): boolean => {
      for (const sym of resolveAliasClosure(call.calleeNames)) {
        if (BILLING_GUARD_CALLEES.has(sym)) return true;
      }
      return false;
    };

    const isRateGuardTarget = (call: (typeof allCalls)[number]): boolean => {
      for (const sym of resolveAliasClosure(call.calleeNames)) {
        if (RATE_LIMIT_GUARD_CALLEES.has(sym)) return true;
      }
      return false;
    };

    for (const route of routeRegistrations) {
      const visitedSpans: RouteAstNode[] = [...route.handlerSpans];
      for (const fnName of route.handlerFnNames) {
        for (const fnSpan of localFuncs.get(fnName) ?? []) {
          visitedSpans.push(fnSpan);
        }
      }
      if (visitedSpans.length === 0) continue;
      const queuedFnNames = new Set<string>();
      const inVisitedSpans = (pos: number, end: number) =>
        visitedSpans.some((span) => span.start <= pos && end <= span.end);

      let expanded = true;
      while (expanded) {
        expanded = false;
        for (const ref of referencedIds) {
          if (queuedFnNames.has(ref.name)) continue;
          const fnSpans = localFuncs.get(ref.name);
          if (!fnSpans) continue;
          if (!visitedSpans.some((span) => span.start <= ref.pos && ref.pos <= span.end)) continue;
          queuedFnNames.add(ref.name);
          for (const fnSpan of fnSpans) {
            if (!visitedSpans.some((s) => s.start === fnSpan.start && s.end === fnSpan.end)) {
              visitedSpans.push(fnSpan);
              expanded = true;
            }
          }
        }
        // Also pull callback/helper names passed via alias identifiers inside visited calls.
        for (const span of [...visitedSpans]) {
          for (const ref of referencedIds) {
            if (ref.pos < span.start || ref.pos > span.end) continue;
            for (const aliasTarget of varAliases.get(ref.name) ?? []) {
              if (queuedFnNames.has(aliasTarget)) continue;
              const fnSpans = localFuncs.get(aliasTarget);
              if (!fnSpans) continue;
              queuedFnNames.add(aliasTarget);
              for (const fnSpan of fnSpans) {
                if (!visitedSpans.some((s) => s.start === fnSpan.start && s.end === fnSpan.end)) {
                  visitedSpans.push(fnSpan);
                  expanded = true;
                }
              }
            }
          }
        }
      }

      const reachableCalls = allCalls.filter((call) => inVisitedSpans(call.start, call.end));
      const directProviderHit = reachableCalls.find(isPaidProviderTarget);
      if (!directProviderHit) {
        if (reachableCalls.some(isBilledTaskTarget)) continue;
        continue;
      }

      const hasBillingGuard = reachableCalls.some(isBillingGuardTarget);
      const hasRateLimitGuard = reachableCalls.some(isRateGuardTarget);
      if (hasBillingGuard && hasRateLimitGuard) continue;

      const missing =
        !hasBillingGuard && !hasRateLimitGuard
          ? "both a billing/balance guard and a rate-limit/admission guard"
          : !hasBillingGuard
            ? "a billing/balance guard (e.g. balance-service, agent-run-billing, isAgentRunBalanceBlocked, admitTtsRequest, getBalanceMicroUsd)"
            : "a rate-limit/admission guard (e.g. checkAIRateLimit, checkRateLimit, admitTtsRequest)";
      violations.push({
        rule: "paid-provider-route-guard",
        file,
        line: lineNumberAt(source, directProviderHit.start),
        message: `Public Hono route handler invokes paid upstream provider (${directProviderHit.text}) without ${missing}`,
      });
    }
  }
  return violations;
}

function stripCommentsPreservingLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

const NODE_FLOW_COMPOSER_POPOVER_FILES = [
  "apps/web/src/components/node-flow/composer.tsx",
  "apps/web/src/components/node-flow/image-parameters.tsx",
  "apps/web/src/components/node-flow/video-controls.tsx",
  "apps/web/src/components/node-flow/image-model-menu.tsx",
  "apps/web/src/components/node-flow/image-model-selector.tsx",
  "apps/web/src/components/node-flow/image-more-menu.tsx",
  "apps/web/src/components/node-flow/mention-picker.tsx",
  "apps/web/src/components/node-flow/subject-reference-picker.tsx",
];

const COMPOSER_FLOATING_TAGS = new Set([
  "Popover",
  "PopoverContent",
  "DropdownMenuContent",
  "SelectContent",
  "HoverCardContent",
]);

/** 23. Bottom-bar Node Flow composer popovers must not use `side="top"` (which occludes the node preview and prompt). */
export function checkNodeFlowComposerPopoverSides(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  for (const file of NODE_FLOW_COMPOSER_POPOVER_FILES) {
    if (!existsSync(join(root, file))) continue;
    const source = readRel(root, file);
    const parsed = parseSync(file, source);
    if (parsed.errors.length) throw new SyntaxError(`${file}: ${parsed.errors[0].message}`);
    const popoverElements = new Set(COMPOSER_FLOATING_TAGS);
    const topIdentifiers = new Set<string>();
    const topSpreadObjects = new Set<string>();

    new Visitor({
      ImportDeclaration(node) {
        if (!/(?:popover|dropdown-menu|select|hover-card)$/i.test(node.source.value)) return;
        for (const spec of node.specifiers) {
          if (spec.type === "ImportNamespaceSpecifier") {
            popoverElements.add(`${spec.local.name}.Root`);
            popoverElements.add(`${spec.local.name}.Content`);
          } else if (spec.type === "ImportSpecifier" || spec.type === "ImportDefaultSpecifier") {
            popoverElements.add(spec.local.name);
          }
        }
      },
      VariableDeclarator(node) {
        if (node.id.type !== "Identifier" || !node.init) return;
        const initText = stripCommentsPreservingLines(source.slice(node.init.start, node.init.end));
        if (node.init.type === "Literal" && /^["'`]top["'`]$/.test(initText.trim())) {
          topIdentifiers.add(node.id.name);
        } else if (
          node.init.type === "ObjectExpression" &&
          /\bside\s*:\s*["'`]top["'`]/.test(initText)
        ) {
          topSpreadObjects.add(node.id.name);
        }
      },
      JSXOpeningElement(node) {
        const tagName = source.slice(node.name.start, node.name.end);
        if (
          !popoverElements.has(tagName) &&
          !/(?:Popover|DropdownMenu|SelectContent)/.test(tagName)
        )
          return;
        for (const attr of node.attributes) {
          if (attr.type === "JSXSpreadAttribute") {
            const spreadText = stripCommentsPreservingLines(
              source.slice(attr.argument.start, attr.argument.end),
            ).trim();
            if (topSpreadObjects.has(spreadText) || /\bside\s*:\s*["'`]top["'`]/.test(spreadText)) {
              violations.push({
                rule: "node-flow-composer-popover-side",
                file,
                line: lineNumberAt(source, attr.start),
                message:
                  'Bottom-bar Node Flow composer popovers must not use `side="top"` (use `side="bottom"` so popovers do not occlude the node preview or prompt)',
              });
            }
            continue;
          }
          if (
            attr.type !== "JSXAttribute" ||
            attr.name.type !== "JSXIdentifier" ||
            attr.name.name !== "side" ||
            !attr.value
          ) {
            continue;
          }
          const attrText = stripCommentsPreservingLines(
            source.slice(attr.value.start, attr.value.end),
          );
          const usesTopIdentifier =
            attr.value.type === "JSXExpressionContainer" &&
            attr.value.expression.type === "Identifier" &&
            topIdentifiers.has(attr.value.expression.name);
          if (/["'`]top["'`]/.test(attrText) || usesTopIdentifier) {
            violations.push({
              rule: "node-flow-composer-popover-side",
              file,
              line: lineNumberAt(source, attr.start),
              message:
                'Bottom-bar Node Flow composer popovers must not use `side="top"` (use `side="bottom"` so popovers do not occlude the node preview or prompt)',
            });
          }
        }
      },
    }).visit(parsed.program);
  }
  return violations;
}

/** Check menu item selection handlers (inline or local function references) and manual handoff wiring. */
export function checkMenuHandoffs(root: string): InvariantViolation[] {
  const issues: InvariantViolation[] = [];
  for (const file of walkFiles(
    root,
    "apps/web",
    (rel) => isNonTestCodeFile(rel) && /\.[jt]sx$/.test(rel),
  )) {
    const source = readRel(root, file);
    if (!/DropdownMenu|dropdown-menu/.test(source)) continue;
    const hasSuspiciousCall = /requestAnimationFrame|setTimeout|querySelector/.test(source);
    const hasManualHandoff = /\buseMenuHandoff\s*\(/.test(source);
    if (!hasSuspiciousCall && !hasManualHandoff) continue;
    const parsed = parseSync(file, source);
    if (parsed.errors.length) throw new SyntaxError(`${file}: ${parsed.errors[0].message}`);
    const items = new Set([
      "DropdownMenuItem",
      "DropdownMenuCheckboxItem",
      "DropdownMenuRadioItem",
    ]);
    const handoffHooks = new Set(["useMenuHandoff"]);
    const inlineHandlers: { start: number; end: number }[] = [];
    const referencedHandlers = new Set<string>();
    const localFunctions = new Map<string, { start: number; end: number }[]>();
    const suspiciousCalls: { start: number; end: number }[] = [];
    const manualHandoffLines: number[] = [];
    let hasOnCloseAutoFocus = false;

    const recordFunctionSpan = (name: string, span: { start: number; end: number }) => {
      const existing = localFunctions.get(name);
      if (existing) existing.push(span);
      else localFunctions.set(name, [span]);
    };

    new Visitor({
      ImportDeclaration(node) {
        if (!/dropdown-menu$/.test(node.source.value)) return;
        for (const spec of node.specifiers) {
          if (spec.type === "ImportNamespaceSpecifier") {
            for (const suffix of ["Item", "CheckboxItem", "RadioItem"])
              items.add(`${spec.local.name}.${suffix}`);
          } else if (spec.type === "ImportSpecifier" && spec.imported.type === "Identifier") {
            if (/^(DropdownMenu)?(Checkbox|Radio)?Item$/.test(spec.imported.name)) {
              items.add(spec.local.name);
            } else if (spec.imported.name === "useMenuHandoff") {
              handoffHooks.add(spec.local.name);
            }
          }
        }
      },
      FunctionDeclaration(node) {
        if (node.id && node.body) {
          recordFunctionSpan(node.id.name, { start: node.body.start, end: node.body.end });
        }
      },
      VariableDeclarator(node) {
        if (node.id.type !== "Identifier" || !node.init) return;
        const fn =
          node.init.type === "ArrowFunctionExpression" || node.init.type === "FunctionExpression"
            ? node.init
            : node.init.type === "CallExpression" &&
                node.init.callee.type === "Identifier" &&
                node.init.callee.name === "useCallback" &&
                (node.init.arguments[0]?.type === "ArrowFunctionExpression" ||
                  node.init.arguments[0]?.type === "FunctionExpression")
              ? node.init.arguments[0]
              : null;
        if (fn) recordFunctionSpan(node.id.name, { start: fn.start, end: fn.end });
      },
      JSXAttribute(attr) {
        if (attr.name.type === "JSXIdentifier" && attr.name.name === "onCloseAutoFocus") {
          hasOnCloseAutoFocus = true;
        }
      },
      JSXOpeningElement(node) {
        if (!items.has(source.slice(node.name.start, node.name.end))) return;
        for (const attr of node.attributes) {
          if (
            attr.type === "JSXAttribute" &&
            attr.name.type === "JSXIdentifier" &&
            (attr.name.name === "onSelect" || attr.name.name === "onClick") &&
            attr.value?.type === "JSXExpressionContainer"
          ) {
            if (attr.value.expression.type === "Identifier") {
              referencedHandlers.add(attr.value.expression.name);
            } else {
              inlineHandlers.push(attr.value);
            }
          }
        }
      },
      CallExpression(call) {
        const callee = call.callee;
        if (callee.type === "Identifier" && handoffHooks.has(callee.name)) {
          manualHandoffLines.push(lineNumberAt(source, call.start));
        }
        const timer = /^(?:(?:window|globalThis)\.)?(?:requestAnimationFrame|setTimeout)$/.test(
          source.slice(callee.start, callee.end),
        );
        const click =
          callee.type === "MemberExpression" &&
          callee.property.type === "Identifier" &&
          callee.property.name === "click" &&
          callee.object.type === "CallExpression" &&
          callee.object.callee.type === "MemberExpression" &&
          callee.object.callee.property.type === "Identifier" &&
          callee.object.callee.property.name === "querySelector";
        if (timer || click) suspiciousCalls.push({ start: call.start, end: call.end });
      },
    }).visit(parsed.program);

    const handlerSpans = [
      ...inlineHandlers,
      ...Array.from(referencedHandlers).flatMap((name) => localFunctions.get(name) ?? []),
    ];
    for (const call of suspiciousCalls) {
      if (!handlerSpans.some((h) => h.start <= call.start && call.end <= h.end)) continue;
      issues.push({
        rule: "menu-handoff",
        file,
        line: lineNumberAt(source, call.start),
        message:
          "Use <DropdownMenu handoffScope={...}> and <DropdownMenuItem onSelectAfterClose={...}> to open the next surface. Avoid timed selection handlers and simulated trigger clicks.",
      });
    }
    if (manualHandoffLines.length > 0 && !hasOnCloseAutoFocus) {
      for (const line of manualHandoffLines) {
        issues.push({
          rule: "menu-handoff",
          file,
          line,
          message:
            "useMenuHandoff requires wiring onCloseAutoFocus to DropdownMenuContent, or prefer <DropdownMenu handoffScope={...}> with <DropdownMenuItem onSelectAfterClose={...}>.",
        });
      }
    }
  }
  return issues;
}

const MODEL_REGISTRY_FILE = "packages/shared/src/config/model-registry.ts";
const MODEL_ROUTES_FILE = "apps/web/src/site/data/model-routes.ts";
const RELEASE_CAMPAIGNS_FILE = "apps/web/src/lib/release-campaign.ts";
const PUBLIC_ROUTES_FILE = "apps/web/public-routes.ts";
const CHANGELOG_ENTRIES_DIR = "apps/web/marketing/data/changelog-entries";
const CHANGELOG_GRACE_DAYS = 7;

/**
 * Models that were live before launches were tracked. Never add to this list: a new model gets a
 * landing page and a `RELEASE_CAMPAIGNS` entry instead, which is what the launch bar announces.
 */
export const MODELS_LAUNCHED_BEFORE_CAMPAIGNS: ReadonlySet<string> = new Set([
  "gpt-image-1.5",
  "gpt-image-2",
  "gpt-image-2.5-flare",
  "gpt-image-2.5-sunburst",
  "gpt-image-2.6-flare",
  "gpt-image-2.6-sunburst",
  "nano-banana-2",
  "nano-banana-2.1",
  "nano-banana-pro",
  "seedream-4.5",
  "seedream-5-lite",
  "seedream-5-pro",
  "seedream-5.5",
  "kling-v4-image",
  "kling-v4-long-image",
  "flux-2-pro",
  "flux-3-image",
  "flux-3-image-klein",
  "ideogram-4.5",
  "midjourney-v7",
  "midjourney-v8.1",
  "midjourney-v8.2",
  "veo-3.1-fast-generate-preview",
  "veo-3.1-generate-preview",
  "kling-v3-pro",
  "seedance-v1.5-pro",
  "seedance-2.0",
  "seedance-2.0-fast",
  "seedance-2.5",
  "seedance-2-5-flash",
  "happy-horse",
  "minimax-h3",
  "grok-imagine-video-1.5",
  "magi-2",
]);

const STATIC_PATHS_FILE = "apps/web/src/site/lib/marketing-routes.ts";
const PUBLIC_PAGES_DIR = "apps/web/src/pages/public";
const PUBLIC_LOCALES = ["zh-CN", "ja", "ko"] as const;
type LaunchOptions = { mode?: "auto" | "oss" | "cloud" };

function isCloud(root: string, options?: LaunchOptions) {
  if (options?.mode && options.mode !== "auto") return options.mode === "cloud";
  return (
    existsSync(join(root, ".upstream-sync-sha")) &&
    existsSync(join(root, "apps/generation-runtime"))
  );
}

export interface LaunchCampaignEntry {
  id: string;
  modelId: string;
  modelIds: string[];
  href: string;
  startedAt: string;
  label: string;
}

// Only accept static data. A spread, computed key or dynamic expression could change ownership.
function unwrap(value: Expression | undefined): Expression | undefined {
  while (
    value?.type === "TSAsExpression" ||
    value?.type === "TSSatisfiesExpression" ||
    value?.type === "ParenthesizedExpression"
  )
    value = value.expression;
  return value;
}

function exportedValues(file: string, source: string) {
  const parsed = parseSync(file, source);
  if (parsed.errors.length) throw new Error(`${file}: ${parsed.errors[0].message}`);
  const values = new Map<string, Expression>();
  for (const statement of parsed.program.body) {
    if (
      statement.type !== "ExportNamedDeclaration" ||
      statement.declaration?.type !== "VariableDeclaration"
    )
      continue;
    for (const { id, init } of statement.declaration.declarations) {
      if (id.type !== "Identifier" || !init) continue;
      if (values.has(id.name)) throw new Error(`${file}: duplicate export ${id.name}`);
      values.set(id.name, init);
    }
  }
  return values;
}

function literal(input: Expression | undefined, name: string, allowEmpty = false) {
  const value = unwrap(input);
  const text =
    value?.type === "TemplateLiteral" && !value.expressions.length
      ? value.quasis[0]?.value.cooked
      : value?.type === "Literal"
        ? value.value
        : undefined;
  if (typeof text !== "string" || (!allowEmpty && !text.trim()))
    throw new Error(`${name} requires a non-empty string literal`);
  return text;
}

function fields(input: Expression | undefined, name: string) {
  const value = unwrap(input);
  if (value?.type !== "ObjectExpression" || !value.properties.length)
    throw new Error(`${name} requires a non-empty object literal`);
  const result = new Map<string, Expression>();
  for (const prop of value.properties) {
    if (
      prop.type !== "Property" ||
      prop.computed ||
      prop.key.type === "PrivateIdentifier" ||
      prop.kind !== "init" ||
      prop.method
    )
      throw new Error(`unsupported property in ${name}`);
    const key = prop.key.type === "Identifier" ? prop.key.name : literal(prop.key, name);
    if (result.has(key) || key === "__proto__")
      throw new Error(`duplicate or invalid key ${name}.${key}`);
    result.set(key, prop.value);
  }
  return result;
}

function arrayValues(input: Expression | undefined, name: string, allowEmpty = false) {
  const value = unwrap(input);
  if (value?.type !== "ArrayExpression" || (!allowEmpty && !value.elements.length))
    throw new Error(`${name} requires ${allowEmpty ? "an" : "a non-empty"} array literal`);
  return value.elements.map((element, i) => {
    if (!element || element.type === "SpreadElement") throw new Error(`unsupported ${name}[${i}]`);
    return element;
  });
}

function strings(value: Expression | undefined, name: string, allowEmpty = false) {
  return arrayValues(value, name, allowEmpty).map((item) => literal(item, name));
}

function registryModalities(source: string) {
  const values = exportedValues(MODEL_REGISTRY_FILE, source);
  const models = new Map<string, string>();
  for (const name of ["IMAGE_MODEL_REGISTRY", "VIDEO_MODEL_REGISTRY"]) {
    for (const [key, value] of fields(values.get(name), name)) {
      const id = literal(fields(value, key).get("id"), `${name}.${key}.id`);
      if (id !== key || models.has(id))
        throw new Error(`duplicate or mismatched ${name} key "${key}" and id "${id}"`);
      models.set(id, name);
    }
  }
  return models;
}

export function parseRegistryModelIds(source: string) {
  return [...registryModalities(source).keys()];
}

export function parseModelPageRoutes(source: string) {
  const value = exportedValues(MODEL_ROUTES_FILE, source).get("modelPageRoutes");
  const routes = new Map<string, string>();
  for (const [key, href] of fields(value, "modelPageRoutes"))
    routes.set(key, literal(href, `modelPageRoutes.${key}`));
  return routes;
}

function validDate(date: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  );
}

const GENERIC_ROUTES = new Set([
  "/app",
  "/changelog",
  "/tools",
  "/pricing",
  "/models",
  "/generator",
  "/image-tools",
  "/styles",
  "/prompts",
  "/gallery",
  "/releases",
  "/blog",
  "/privacy",
  "/terms",
]);

export function parseLaunchCampaigns(source: string): LaunchCampaignEntry[] {
  const values = exportedValues(RELEASE_CAMPAIGNS_FILE, source);
  const ids = new Set<string>();
  return arrayValues(values.get("RELEASE_CAMPAIGNS"), "RELEASE_CAMPAIGNS").map((value, index) => {
    const row = fields(value, `RELEASE_CAMPAIGNS[${index}]`);
    const id = literal(row.get("id"), "campaign id");
    if (ids.has(id)) throw new Error(`duplicate campaign id "${id}"`);
    ids.add(id);
    const modelId = literal(row.get("modelId"), `${id}.modelId`);
    const modelIds = row.has("modelIds")
      ? strings(row.get("modelIds"), `${id}.modelIds`)
      : [modelId];
    if (!modelIds.includes(modelId) || new Set(modelIds).size !== modelIds.length)
      throw new Error(`${id}.modelIds must include "${modelId}" and contain unique IDs`);
    const href = literal(row.get("href"), `${id}.href`);
    if (
      !/^\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(href) ||
      href.endsWith("-generator") ||
      GENERIC_ROUTES.has(href)
    )
      throw new Error(`${id} needs a dedicated model page, got "${href}"`);
    const startedAt = literal(row.get("startedAt"), `${id}.startedAt`);
    if (
      !validDate(startedAt.slice(0, 10)) ||
      !/^\d{4}-\d{2}-\d{2}(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(
        startedAt,
      ) ||
      !Number.isFinite(Date.parse(startedAt))
    )
      throw new Error(`invalid startedAt for ${id}`);
    const days = unwrap(row.get("activeDays"));
    if (
      days?.type !== "Literal" ||
      typeof days.value !== "number" ||
      !Number.isFinite(days.value) ||
      days.value <= 0
    )
      throw new Error(`${id}.activeDays must be positive`);
    const labels = fields(row.get("label"), `${id}.label`);
    for (const locale of PUBLIC_LOCALES) literal(labels.get(locale), `${id}.label.${locale}`);
    return {
      id,
      modelId,
      modelIds,
      href,
      startedAt,
      label: literal(labels.get("en"), `${id}.label.en`),
    };
  });
}

export const BEFORE_ALL_LOCALE_LAUNCH_HREFS: ReadonlySet<string> = Object.freeze(
  new Set(["/kling-image-4-0-long-image"]),
);

type ReportLaunch = (file: string, message: string) => void;

const ALLOWED_PUBLIC_ROUTE_SPREAD_SOURCES = new Set([
  "designStyleCollection",
  "newModelPageSlugs",
  "blogPosts",
  "browserImageToolPages",
]);

function spreadRootIdentifier(input: Expression | undefined): string | null {
  let current = unwrap(input);
  while (current) {
    if (current.type === "Identifier") return current.name;
    if (current.type === "CallExpression" && current.callee.type === "MemberExpression") {
      current = unwrap(current.callee.object);
      continue;
    }
    return null;
  }
  return null;
}

function collectNotEqualStrings(input: Expression | undefined, param: string, out: Set<string>) {
  const node = unwrap(input);
  if (!node) return;
  if (node.type === "LogicalExpression" && node.operator === "&&") {
    collectNotEqualStrings(node.left, param, out);
    collectNotEqualStrings(node.right, param, out);
    return;
  }
  if (node.type === "BinaryExpression" && (node.operator === "!==" || node.operator === "!=")) {
    const left = unwrap(node.left);
    const right = unwrap(node.right);
    if (
      left?.type === "Identifier" &&
      left.name === param &&
      right?.type === "Literal" &&
      typeof right.value === "string"
    ) {
      out.add(right.value);
    } else if (
      right?.type === "Identifier" &&
      right.name === param &&
      left?.type === "Literal" &&
      typeof left.value === "string"
    ) {
      out.add(left.value);
    }
  }
}

function collectFilteredExclusions(input: Expression | undefined, out: Set<string>) {
  let current = unwrap(input);
  while (current?.type === "CallExpression" && current.callee.type === "MemberExpression") {
    if (
      !current.callee.computed &&
      current.callee.property.type === "Identifier" &&
      current.callee.property.name === "filter" &&
      current.arguments.length === 1 &&
      current.arguments[0].type === "ArrowFunctionExpression" &&
      current.arguments[0].params.length === 1 &&
      current.arguments[0].params[0].type === "Identifier" &&
      current.arguments[0].expression &&
      current.arguments[0].body.type !== "BlockStatement"
    ) {
      collectNotEqualStrings(current.arguments[0].body, current.arguments[0].params[0].name, out);
    }
    current = unwrap(current.callee.object);
  }
}

function publicRouteObjects(input: Expression | undefined) {
  const value = unwrap(input);
  if (value?.type !== "ArrayExpression" || !value.elements.length)
    throw new Error("publicRouteEntries requires a non-empty array literal");
  const rows: Map<string, Expression>[] = [];
  let hasNewModelSpread = false;
  const excludedNewModelSlugs = new Set<string>();
  for (const [index, element] of value.elements.entries()) {
    if (!element) throw new Error(`unsupported publicRouteEntries[${index}]`);
    if (element.type === "SpreadElement") {
      const rootName = spreadRootIdentifier(element.argument);
      if (!rootName || !ALLOWED_PUBLIC_ROUTE_SPREAD_SOURCES.has(rootName)) {
        throw new Error(`unsupported publicRouteEntries[${index}]`);
      }
      if (rootName === "newModelPageSlugs") {
        hasNewModelSpread = true;
        collectFilteredExclusions(element.argument, excludedNewModelSlugs);
      }
      continue;
    }
    rows.push(fields(element, "publicRouteEntries"));
  }
  return { rows, hasNewModelSpread, excludedNewModelSlugs };
}

function publicPathLiterals(
  input: Expression | undefined,
  name: string,
  values: Map<string, Expression>,
  seen = new Set<string>(),
): string[] {
  const value = unwrap(input);
  if (value?.type !== "ArrayExpression") throw new Error(`${name} requires an array literal`);
  const paths: string[] = [];
  for (const [index, element] of value.elements.entries()) {
    if (!element) throw new Error(`unsupported ${name}[${index}]`);
    if (element.type !== "SpreadElement") {
      paths.push(literal(element, name));
      continue;
    }
    const spread = unwrap(element.argument);
    if (spread?.type === "Identifier" && values.has(spread.name)) {
      if (seen.has(spread.name)) throw new Error(`circular spread ${spread.name} in ${name}`);
      seen.add(spread.name);
      paths.push(...publicPathLiterals(values.get(spread.name), spread.name, values, seen));
      continue;
    }
    if (
      spread?.type === "CallExpression" &&
      spread.callee.type === "MemberExpression" &&
      !spread.callee.computed &&
      spread.callee.property.type === "Identifier" &&
      spread.callee.property.name === "map" &&
      unwrap(spread.callee.object)?.type === "Identifier" &&
      (unwrap(spread.callee.object) as { name: string }).name === "LOCALIZED_PUBLIC_LOCALES" &&
      spread.arguments.length === 1 &&
      spread.arguments[0].type === "ArrowFunctionExpression" &&
      spread.arguments[0].params.length === 1 &&
      spread.arguments[0].params[0].type === "Identifier" &&
      spread.arguments[0].expression &&
      spread.arguments[0].body.type !== "BlockStatement"
    ) {
      const paramName = spread.arguments[0].params[0].name;
      const body = unwrap(spread.arguments[0].body);
      if (
        body?.type === "TemplateLiteral" &&
        body.expressions.length === 1 &&
        body.expressions[0].type === "Identifier" &&
        body.expressions[0].name === paramName &&
        body.quasis.length === 2 &&
        body.quasis[0]?.value.cooked === "/" &&
        typeof body.quasis[1]?.value.cooked === "string" &&
        /^\/[a-z0-9][a-z0-9/_-]*$/i.test(body.quasis[1].value.cooked)
      ) {
        paths.push(`/${body.quasis[1].value.cooked.replace(/^\/+/, "")}`);
        continue;
      }
    }
    throw new Error(`unsupported ${name}[${index}]`);
  }
  return paths;
}

function checkCloudPages(
  root: string,
  hrefs: Set<string>,
  report: ReportLaunch,
  newModelSlugs: readonly string[] = [],
) {
  const values = exportedValues(PUBLIC_ROUTES_FILE, readRel(root, PUBLIC_ROUTES_FILE));
  const routes = new Map<string, Map<string, Expression>>();
  const { rows, hasNewModelSpread, excludedNewModelSlugs } = publicRouteObjects(
    values.get("publicRouteEntries"),
  );
  for (const row of rows) {
    const href = `/${literal(row.get("path"), "public route path", true)}`;
    if (routes.has(href)) throw new Error(`duplicate public route "${href}"`);
    routes.set(href, row);
  }
  if (hasNewModelSpread) {
    for (const slug of newModelSlugs) {
      if (excludedNewModelSlugs.has(slug)) continue;
      const spreadHref = `/${slug}`;
      if (routes.has(spreadHref)) {
        report(PUBLIC_ROUTES_FILE, `duplicate public route "${spreadHref}" from newModelPageSlugs`);
      }
      if (hrefs.has(spreadHref)) {
        report(
          PUBLIC_ROUTES_FILE,
          `launch page "${spreadHref}" cannot use newModelPageSlugs fallback`,
        );
      }
    }
  }
  for (const name of ["publicNoindexPaths", "publicPreviewPaths"]) {
    const paths = publicPathLiterals(values.get(name), name, values);
    for (const path of paths) {
      const href = `/${path}`.replace(/^\/+(?:(?:en|zh-CN|ja|ko)\/)?/, "/").replace(/\/+$/, "");
      if (hrefs.has(href)) report(PUBLIC_ROUTES_FILE, `${href} is in ${name}`);
    }
  }
  for (const href of hrefs) {
    const row = routes.get(href);
    if (!row) {
      report(PUBLIC_ROUTES_FILE, `launch page "${href}" is not registered in publicRouteEntries`);
      continue;
    }
    const locales = strings(
      row.get("locales") ?? values.get("LOCALIZED_PUBLIC_LOCALES"),
      `${href} locales`,
      true,
    );
    if (BEFORE_ALL_LOCALE_LAUNCH_HREFS.has(href)) {
      if (
        !locales.length ||
        !locales.every((locale) => (PUBLIC_LOCALES as readonly string[]).includes(locale))
      )
        report(PUBLIC_ROUTES_FILE, `${href} needs valid public locales`);
    } else if (!PUBLIC_LOCALES.every((locale) => locales.includes(locale)))
      report(
        PUBLIC_ROUTES_FILE,
        `${href} needs all public locales (zh-CN, ja, ko plus default English)`,
      );
    const module = literal(row.get("module"), `${href} module`);
    if (!/^pages\/public\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.tsx$/.test(module)) {
      report(PUBLIC_ROUTES_FILE, `${href} needs a pages/public module`);
      continue;
    }
    const file = `apps/web/src/${module}`;
    if (!existsSync(join(root, file))) {
      report(file, `${href} missing public page ${file}`);
      continue;
    }
    const handle = exportedValues(file, readRel(root, file)).get("handle");
    const indexable = unwrap(fields(handle, `${file} handle (indexable: true)`).get("indexable"));
    if (indexable?.type !== "Literal" || indexable.value !== true)
      report(file, `${href} must export an indexable page handle`);
  }
}

/** 25. A shared landing page does not grant implicit campaign ownership. */
export function checkModelLaunchCampaigns(
  root: string,
  options?: LaunchOptions,
): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const report: ReportLaunch = (file, message) =>
    violations.push({ rule: "model-launch-campaign", file, message });
  const cloud = isCloud(root, options);
  const required = [
    MODEL_REGISTRY_FILE,
    MODEL_ROUTES_FILE,
    RELEASE_CAMPAIGNS_FILE,
    STATIC_PATHS_FILE,
  ];
  if (cloud) required.push(PUBLIC_ROUTES_FILE, PUBLIC_PAGES_DIR);
  for (const file of required) {
    if (!existsSync(join(root, file))) report(file, `missing required launch input ${file}`);
  }
  if (violations.length) return violations;

  let file = MODEL_REGISTRY_FILE;
  try {
    const models = registryModalities(readRel(root, file));
    file = MODEL_ROUTES_FILE;
    const modelRoutesSource = readRel(root, file);
    const routes = parseModelPageRoutes(modelRoutesSource);
    const rawNewSlugs = exportedValues(file, modelRoutesSource).get("newModelPageSlugs");
    const newModelSlugs = rawNewSlugs ? strings(rawNewSlugs, "newModelPageSlugs", true) : [];
    file = STATIC_PATHS_FILE;
    const paths = new Set(
      strings(
        exportedValues(file, readRel(root, file)).get("STATIC_MARKETING_PATHS"),
        "STATIC_MARKETING_PATHS",
      ),
    );
    file = RELEASE_CAMPAIGNS_FILE;
    const campaigns = parseLaunchCampaigns(readRel(root, file));
    const owners = new Map<string, string>();
    const pages = new Set<string>();
    for (const campaign of campaigns) {
      const { modelId, href, id } = campaign;
      if (pages.has(href))
        report(file, `multiple campaigns for ${href} must declare one family in modelIds`);
      pages.add(href);
      for (const member of campaign.modelIds) {
        if (!models.has(member))
          report(file, `campaign model "${member}" is not in the model registry`);
        else if (models.get(member) !== models.get(modelId))
          report(file, `${member} and ${modelId} must have the same modality`);
        if (owners.has(member))
          report(file, `${member} belongs to both ${owners.get(member)} and ${id}`);
        owners.set(member, id);
        if (routes.get(member) !== href)
          report(
            file,
            `campaign for "${member}" links to "${href}", but its landing page is "${routes.get(member) ?? "missing"}"`,
          );
      }
    }
    for (const modelId of models.keys()) {
      if (MODELS_LAUNCHED_BEFORE_CAMPAIGNS.has(modelId)) continue;
      const route = routes.get(modelId);
      if (!route)
        report(MODEL_ROUTES_FILE, `new model "${modelId}" has no landing page in modelPageRoutes`);
      else if (!paths.has(route))
        report(STATIC_PATHS_FILE, `${route} is missing from STATIC_MARKETING_PATHS`);
      if (!owners.has(modelId))
        report(file, `new model "${modelId}" is not announced in modelId or modelIds`);
    }
    if (cloud) {
      file = PUBLIC_ROUTES_FILE;
      checkCloudPages(root, pages, report, newModelSlugs);
    }
  } catch (error) {
    report(file, String(error));
  }
  return violations;
}

function changelogLinks(markdown: string) {
  const links = new Set<string>();
  let fence = "";
  for (const line of markdown.split(/\r?\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker?.[1].startsWith(fence) && !marker[2].trim()) fence = "";
    } else if (marker) {
      fence = marker[1];
    } else {
      for (const match of line.matchAll(/(?<![!\\])\[[^\]\n]+\]\((\/[^)\s]+)\)/g))
        links.add(match[1]);
    }
  }
  return links;
}

/** 26. Cloud launch notes must name the model and link both localized pages. */
export function checkLaunchChangelogEntries(
  root: string,
  options?: LaunchOptions,
): InvariantViolation[] {
  if (!isCloud(root, options)) return [];
  const rule = "launch-changelog-entry";
  const directory = join(root, CHANGELOG_ENTRIES_DIR);
  if (!existsSync(directory))
    return [
      {
        rule,
        file: CHANGELOG_ENTRIES_DIR,
        message: `missing required Cloud directory ${CHANGELOG_ENTRIES_DIR}`,
      },
    ];
  let file = RELEASE_CAMPAIGNS_FILE;
  try {
    const campaigns = parseLaunchCampaigns(readRel(root, file));
    file = CHANGELOG_ENTRIES_DIR;
    const names = readdirSync(directory).filter((name) => name.endsWith(".ts"));
    if (!names.length) throw new Error("empty changelog-entries directory");
    const entries = names.map((name) => {
      file = `${CHANGELOG_ENTRIES_DIR}/${name}`;
      const values = exportedValues(file, readRel(root, file));
      const meta = fields(values.get("meta"), "meta");
      const date = literal(meta.get("date"), "meta.date");
      if (!validDate(date)) throw new Error(`invalid meta.date ${date}`);
      literal(meta.get("version"), "meta.version");
      literal(meta.get("titleZh"), "meta.titleZh");
      return {
        date,
        title: literal(meta.get("title"), "meta.title"),
        body: changelogLinks(literal(values.get("body"), "body")),
        bodyZh: changelogLinks(literal(values.get("bodyZh"), "bodyZh")),
      };
    });
    return campaigns.flatMap((campaign) => {
      const earliest = new Date(Date.parse(campaign.startedAt) - CHANGELOG_GRACE_DAYS * 86_400_000)
        .toISOString()
        .slice(0, 10);
      const announced = entries.some(
        (entry) =>
          entry.date >= earliest &&
          entry.title.includes(campaign.label) &&
          entry.body.has(campaign.href) &&
          entry.bodyZh.has(`/zh-CN${campaign.href}`),
      );
      return announced
        ? []
        : [
            {
              rule,
              file: CHANGELOG_ENTRIES_DIR,
              message: `launch "${campaign.label}" (${campaign.startedAt.slice(0, 10)}) needs a changelog entry on or after ${earliest} linking ${campaign.href} and /zh-CN${campaign.href}`,
            },
          ];
    });
  } catch (error) {
    return [{ rule, file, message: String(error) }];
  }
}

export function checkApiTestsImportTheirSources(root: string): InvariantViolation[] {
  const violations: InvariantViolation[] = [];
  const quoted = /["'`]([^"'`]+)["'`]/g;
  for (const file of walkFiles(root, "apps/api/src", (path) => path.endsWith(".test.ts"))) {
    const source = readFileSync(join(root, file), "utf8");
    const flag = (index: number, message: string) =>
      violations.push({
        rule: "api-test-imports-sources",
        file,
        line: source.slice(0, index).split("\n").length,
        message,
      });
    const { staticImports, dynamicImports } = parseSync(file, source).module;
    const imported = new Set(staticImports.map(({ moduleRequest }) => moduleRequest.value));
    for (const { start, moduleRequest } of dynamicImports) {
      const request = source.slice(moduleRequest.start, moduleRequest.end);
      const path = /^(["'`])([^"'`$]+)\1$/.exec(request)?.[2];
      if (path) imported.add(path);
      else flag(start, "CI cannot follow a computed import; write the module path in import()");
    }
    const covered = new Set(
      [...imported].map((path) => join(dirname(file), path).replace(/\.[jt]s$/, "")),
    );
    const paths =
      /\b(?:join|resolve)\(\s*import\.meta\.dirname\s*,([^()]*)\)|\bnew URL\(([^()]*),\s*import\.meta\.url\s*,?\s*\)/g;
    for (const { index, 1: joined, 2: url } of source.matchAll(paths)) {
      const parts = [...(joined ?? url).matchAll(quoted)].map((match) => match[1]);
      const target = join(dirname(file), ...parts);
      if (!/^apps\/api\/.*(?<!\.test)\.ts$/.test(target) || !existsSync(join(root, target)))
        continue;
      if (!covered.has(target.replace(/\.ts$/, "")))
        flag(index, `CI skips this test when ${target} changes; import that file here too`);
    }
  }
  return violations;
}

export function checkAllRepoInvariants(
  root = process.cwd(),
  addedFiles: readonly string[] = [],
): InvariantViolation[] {
  return [
    ...checkDrizzleTimestamps(root),
    ...checkDrizzleJournalParity(root),
    ...checkRouteCreditMutations(root),
    ...checkHonoAppTypeChain(root),
    ...checkNoVertexAi(root),
    ...checkNoJsonRepair(root),
    ...checkGenerationCorePurity(root),
    ...checkSharedBoundary(root),
    ...checkMediaProcessorImageBoundary(root),
    ...checkPortlessDevScripts(root),
    ...checkWebIcons(root),
    ...checkMenuHandoffs(root),
    ...checkWebInlineLocaleCopy(root),
    ...checkMarketingTokenScope(root),
    ...checkPublicMainLandmarks(root),
    ...checkPromptCraftAndDocRefs(root),
    ...checkPaywallErrorStatus(root),
    ...checkZhCreditsTerminology(root),
    ...checkNewSourcesHaveFocusedTests(root, addedFiles),
    ...checkPrimaryForegroundContrast(root),
    ...checkCanvasPersistentChromeRoles(root),
    ...checkNoSpinnerWithShimmer(root),
    ...checkPaidProviderRoutesGuarded(root),
    ...checkNodeFlowComposerPopoverSides(root),
    ...checkModelLaunchCampaigns(root),
    ...checkLaunchChangelogEntries(root),
    ...checkApiTestsImportTheirSources(root),
  ];
}

function main(): number {
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const violations = checkAllRepoInvariants(root, addedFilesSinceBase(root));
  if (violations.length === 0) {
    console.log("✅ check-repo-invariants: all 27 structural and hygiene checks passed");
    return 0;
  }
  console.error(`❌ check-repo-invariants: ${violations.length} violation(s) found:`);
  for (const v of violations) {
    const loc = v.line ? `${v.file}:${v.line}` : v.file;
    console.error(`  [${v.rule}] ${loc} — ${v.message}`);
  }
  return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
