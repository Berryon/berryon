#!/usr/bin/env node --import tsx
/**
 * Guard that the pnpm currently driving the toolchain matches the version
 * pinned in the repo root package.json "packageManager" field.
 *
 * Background: Berryon pins pnpm@11.25.0 in "packageManager". Commands that
 * invoke a bare pnpm resolve whatever is on the developer's PATH, so a
 * globally-installed pnpm of a different major (e.g. v12) makes local scripts
 * run under a different toolchain than CI (which pins 11.25.0 via
 * pnpm/action-setup and corepack). That mismatch is the source of the
 * recurring "Playwright subprocess picked up system pnpm" failures.
 *
 * This guard fails fast with an actionable message when the actively-running
 * pnpm is not the pinned one. Run it at the front of the aggregate flows
 * (quality, test:run) and in the pre-commit hook.
 *
 * NOTE: launch it with node --import tsx (NOT npx tsx) so the script inherits
 * pnpm's npm_config_user_agent and can detect the actual running pnpm; npx
 * wraps the process and rewrites that env var.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const pkgPath = path.join(ROOT, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));

const managerField = pkg.packageManager;
const managerMatch = /^pnpm@(\S+)$/.exec(managerField ?? "");
if (!managerMatch) {
  console.error("check-pnpm-version: packageManager \"" + managerField + "\" is not \"pnpm@<version>\". Check " + pkgPath + ".");
  process.exit(1);
}
const expected = managerMatch[1];

// pnpm sets npm_config_user_agent for scripts it runs, e.g. "pnpm/11.25.0 npm/? node/24 ...".
function activePnpmVersion() {
  const ua = process.env.npm_config_user_agent ?? "";
  const m = /^pnpm\/(\S+)/.exec(ua);
  if (!m) return null;
  return m[1].replace(/\+.*$/, ""); // strip build metadata, e.g. "+sha.xxx"
}

let active = activePnpmVersion();
if (!active) {
  // Fallback: not running inside a pnpm script env; inspect the pnpm on PATH instead.
  try {
    active = execFileSync("pnpm", ["--version"], { encoding: "utf-8" }).trim();
  } catch {
    console.error("check-pnpm-version: could not determine the active pnpm version.");
    console.error("  Run it via pnpm or corepack, e.g. corepack pnpm@11.25.0 check:pnpm.");
    process.exit(1);
  }
}

const sameMajor = active.split(".")[0] === expected.split(".")[0];

if (active === expected) {
  console.log("✅ check-pnpm-version: pnpm " + active + " matches pinned " + managerField + ".");
  process.exit(0);
}

console.error("");
console.error("❌ check-pnpm-version: this command ran with pnpm@" + active + ", but " + ROOT + " pins " + managerField + ".");
console.error("   CI and the repo convention use the pinned pnpm, so local tooling must match.");
if (sameMajor) {
  console.error("   Right pnpm major (" + active.split(".")[0] + "), but not the exact pinned patch (" + expected + ").");
}
console.error("");
console.error("   Re-run with the repo-pinned toolchain:");
console.error("     corepack pnpm@" + expected + " <command>");
console.error("   Or enable corepack so a bare pnpm resolves to the pinned version:");
console.error("     corepack enable");
process.exit(1);
