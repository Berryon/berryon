import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const checkScript = resolve("scripts/check-pnpm-version.ts");
const tsxLoader = createRequire(resolve("package.json")).resolve("tsx");

function runCheck(version: string) {
  const cwd = mkdtempSync(join(tmpdir(), "berryon-pnpm-pin-"));
  try {
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ packageManager: "pnpm@12.5.1" }));
    writeFileSync(
      join(cwd, "pnpm-lock.yaml"),
      `packageManagerDependencies:\n  pnpm:\n    specifier: 12.5.1\n    version: ${version}\n`,
    );
    return spawnSync(process.execPath, ["--import", tsxLoader, checkScript], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, npm_config_user_agent: "pnpm/12.5.1" },
    });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

test("pnpm guard checks both requested and resolved installer versions", () => {
  const valid = runCheck("12.5.1");
  assert.equal(valid.status, 0, valid.stderr);

  const mismatch = runCheck("12.4.0");
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.stderr, /resolved pnpm@12\.4\.0/);
});
