#!/usr/bin/env node --import tsx
import { execFileSync } from "node:child_process";
/**
 * Guard that the pnpm currently driving the toolchain matches the version
 * pinned in the repo root package.json "packageManager" field.
 *
 * Background: Berryon pins pnpm@12.5.1 in "packageManager". Commands that
 * invoke a bare pnpm resolve whatever is on the developer's PATH, so a
 * globally-installed pnpm of a different major (e.g. v11) makes local scripts
 * run under a different toolchain than CI (which pins 12.5.1 via
 * pnpm/action-setup and corepack). That mismatch is the source of the
 * recurring "Playwright subprocess picked up system pnpm" failures.
 *
 * pnpm 12 makes that mismatch louder instead of silent: under corepack a
 * non-pinned version stops with ERR_PNPM_BAD_PM_VERSION, and pnpm invoked
 * directly reports that it switches to the pinned version itself. The guard
 * still owns the answer to "which pnpm actually ran", including a pnpm resolved
 * by a nested script, so keep it at the front of the aggregate flows.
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

const ROOT = process.cwd();
const pkgPath = path.join(ROOT, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));

const managerField = pkg.packageManager;
const managerMatch = /^pnpm@(\S+)$/.exec(managerField ?? "");
if (!managerMatch) {
  console.error(
    'check-pnpm-version: packageManager "' +
      managerField +
      '" is not "pnpm@<version>". Check ' +
      pkgPath +
      ".",
  );
  process.exit(1);
}
const expected = managerMatch[1];

// pnpm 12 records the pinned installer in pnpm-lock.yaml and refuses --frozen-lockfile when the
// two disagree (ERR_PNPM_FROZEN_LOCKFILE_WITH_OUTDATED_LOCKFILE). Catch that half-updated state
// here instead of in CI: the pin and the lockfile must move in the same commit.
function recordedInstallerPin() {
  let text: string;
  try {
    text = fs.readFileSync(path.join(ROOT, "pnpm-lock.yaml"), "utf-8");
  } catch {
    return null;
  }
  const m =
    /packageManagerDependencies:\s*\n\s*pnpm:\s*\n\s*specifier:\s*(\S+)\s*\n\s*version:\s*(\S+)/.exec(
      text,
    );
  return m ? { specifier: m[1], version: m[2] } : null;
}

const recorded = recordedInstallerPin();
if (recorded?.specifier !== expected || recorded.version !== expected) {
  console.error("");
  console.error(
    "❌ check-pnpm-version: pnpm-lock.yaml records " +
      (recorded
        ? `specifier pnpm@${recorded.specifier} and resolved pnpm@${recorded.version}`
        : "no pinned installer") +
      ", but package.json pins " +
      managerField +
      ".",
  );
  console.error(
    "   pnpm 12 fails a frozen install while the two disagree. Migrate the lockfile with the pinned pnpm:",
  );
  console.error("     corepack pnpm@" + expected + " install --lockfile-only");
  process.exit(1);
}

// pnpm sets npm_config_user_agent for scripts it runs, e.g. "pnpm/12.5.1 npm/? node/24 ...".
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
    console.error("  Run it via pnpm or corepack, e.g. corepack pnpm@12.5.1 check:pnpm.");
    process.exit(1);
  }
}

const sameMajor = active.split(".")[0] === expected.split(".")[0];

if (active === expected) {
  console.log(
    "✅ check-pnpm-version: pnpm " +
      active +
      " matches pinned " +
      managerField +
      ", and pnpm-lock.yaml records the same installer.",
  );
  process.exit(0);
}

console.error("");
console.error(
  "❌ check-pnpm-version: this command ran with pnpm@" +
    active +
    ", but " +
    ROOT +
    " pins " +
    managerField +
    ".",
);
console.error("   CI and the repo convention use the pinned pnpm, so local tooling must match.");
if (sameMajor) {
  console.error(
    "   Right pnpm major (" +
      active.split(".")[0] +
      "), but not the exact pinned patch (" +
      expected +
      ").",
  );
}
console.error("");
console.error("   Re-run with the repo-pinned toolchain:");
console.error("     corepack pnpm@" + expected + " <command>");
console.error("   Or enable corepack so a bare pnpm resolves to the pinned version:");
console.error("     corepack enable");
process.exit(1);
