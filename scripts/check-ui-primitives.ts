/**
 * Repo-level guard for the shared UI primitives contract.
 *
 * `apps/web/src/components/ui/public-select-usage.test.ts` covers the same rules inside the web
 * test suite, but a stale worktree commit can delete that test together with the primitives. This
 * check runs from `scripts/ci-check.mjs` for every Web change and from `pnpm quality`, so the
 * component contract and the guard test itself have two independent failure signals.
 *
 * Rules:
 * - `MarketingSelect` and its guard test must exist.
 * - Public/marketing surfaces must not use a raw `<select>`.
 * - The shared `SelectTrigger` must keep the 16px caret inset and a non-shrinking icon.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const repoRoot = resolve(import.meta.dirname, "..");
const sharedSelect = "apps/web/src/components/ui/marketing-select.tsx";
const guardTest = "apps/web/src/components/ui/public-select-usage.test.ts";
const primitive = "apps/web/src/components/ui/select.tsx";
const surfaces = [
  "apps/web/marketing/components",
  "apps/web/src/components/public",
  "apps/web/src/pages/public",
];

const errors: string[] = [];

function requireFile(path: string): string | null {
  const full = join(repoRoot, path);
  if (!existsSync(full)) {
    errors.push(`missing required file: ${path}`);
    return null;
  }
  return readFileSync(full, "utf8");
}

function collectTsx(directory: string): string[] {
  const full = join(repoRoot, directory);
  if (!existsSync(full)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    const child = join(full, entry.name);
    if (entry.isDirectory()) files.push(...collectTsx(relative(repoRoot, child)));
    else if (entry.isFile() && entry.name.endsWith(".tsx") && !entry.name.includes(".test."))
      files.push(child);
  }
  return files;
}

const marketingSelect = requireFile(sharedSelect);
if (marketingSelect) {
  for (const token of ["h-11", "rounded-xl", "px-4"]) {
    if (!marketingSelect.includes(token)) {
      errors.push(`${sharedSelect} must keep ${token} in the public trigger token set`);
    }
  }
}

if (existsSync(join(repoRoot, "apps/web/src/pages/public"))) {
  requireFile(guardTest);
}

const primitiveSource = requireFile(primitive);
if (primitiveSource) {
  if (!primitiveSource.includes("pl-3 pr-4")) {
    errors.push(`${primitive} must reserve a 16px caret inset (pl-3 pr-4)`);
  }
  if (!primitiveSource.includes("shrink-0")) {
    errors.push(`${primitive} caret icon must not shrink (shrink-0)`);
  }
}

for (const surface of surfaces) {
  for (const file of collectTsx(surface)) {
    if (/<select\b/.test(readFileSync(file, "utf8"))) {
      errors.push(
        `raw <select> on a public surface: ${relative(repoRoot, file)} — use MarketingSelect`,
      );
    }
  }
}

if (errors.length > 0) {
  console.error("check-ui-primitives: FAILED");
  for (const error of errors) console.error(`  - ${error}`);
  process.exitCode = 1;
} else {
  console.log("✅ check-ui-primitives: shared select contract intact");
}
