import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "berryon-selfhost-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "scripts"));
  for (const file of ["scripts/setup-selfhost.sh", ".env.selfhost.example"]) {
    copyFileSync(join(import.meta.dirname, "..", file), join(cwd, file));
  }
  const config = join(cwd, ".env.selfhost");
  const run = (...args) =>
    spawnSync("sh", ["scripts/setup-selfhost.sh", ...args], {
      cwd,
      encoding: "utf8",
      env: {
        PATH: `${cwd}:${process.env.PATH}`,
        DATABASE_URL: "external-db",
        FAL_KEY: "external-key",
        DEEPSEEK_API_KEY: "external-llm-key",
      },
    });
  return { cwd, config, run };
}

test("local setup generates distinct private secrets once, without printing them", (t) => {
  const { config, run } = fixture(t);
  const init = run("--init-only");
  assert.equal(init.status, 0, init.stderr);
  const content = readFileSync(config, "utf8");
  assert.equal(statSync(config).mode & 0o777, 0o600);
  const values = Object.fromEntries(
    content
      .split("\n")
      .filter((line) => /^[A-Z]/.test(line))
      .map((line) => line.split("=")),
  );
  const secrets = [
    values.BETTER_AUTH_SECRET,
    values.BYOK_ENCRYPTION_KEY,
    values.POSTGRES_PASSWORD,
    values.S3_SECRET_ACCESS_KEY,
  ];
  assert.equal(new Set(secrets).size, 4);
  for (const secret of secrets) {
    assert.match(secret, /^[a-f0-9]{64}$/);
    assert.equal((init.stdout + init.stderr).includes(secret), false);
  }
  assert.equal(new URL(values.DATABASE_URL).password, values.POSTGRES_PASSWORD);
  const edited = content.replace("BERRYON_WEB_PORT=8080", "BERRYON_WEB_PORT=18080");
  writeFileSync(config, edited);
  assert.equal(run("--init-only").status, 0);
  assert.equal(readFileSync(config, "utf8"), edited);
});

test("rejects copied placeholders and symlinks without modifying either", (t) => {
  const { cwd, config, run } = fixture(t);
  const template = join(cwd, ".env.selfhost.example");
  copyFileSync(template, config);
  assert.match(run("--init-only").stderr, /placeholder/);
  assert.equal(readFileSync(config, "utf8"), readFileSync(template, "utf8"));
  rmSync(config);
  symlinkSync(template, config);
  assert.match(run("--init-only").stderr, /symlink/);
});

test("Compose sees only local credentials and startup waits for readiness", (t) => {
  const { cwd, run } = fixture(t);
  const docker = join(cwd, "docker");
  writeFileSync(
    docker,
    `#!/bin/sh
set -eu
[ -z "\${DATABASE_URL:-}" ] && [ -z "\${FAL_KEY:-}" ] && [ -z "\${DEEPSEEK_API_KEY:-}" ] || exit 4
case "$*" in
  "compose version"|info) ;;
  "compose -f docker-compose.selfhost.yml --env-file .env.selfhost config --quiet") ;;
  "compose -f docker-compose.selfhost.yml --env-file .env.selfhost up --build --detach --wait --wait-timeout 180") touch ready ;;
  *"port web 8080") test -e ready && echo 127.0.0.1:18080 ;;
  *) exit 5 ;;
esac
`,
  );
  chmodSync(docker, 0o700);
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /http:\/\/localhost:18080/);
});
