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
  assert.equal(values.SELF_HOST_LOCAL_LOGIN, "true");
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
  const { cwd, config, run } = fixture(t);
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
  assert.match(result.stdout, /signed in automatically/);
  writeFileSync(
    config,
    readFileSync(config, "utf8").replace(
      "SELF_HOST_LOCAL_LOGIN=true",
      "SELF_HOST_LOCAL_LOGIN=false",
    ),
  );
  const manual = run();
  assert.equal(manual.status, 0, manual.stderr);
  assert.match(manual.stdout, /email code/);
  assert.doesNotMatch(manual.stdout, /signed in automatically/);
});

test("older DeepSeek settings are called out without exposing or overwriting keys", (t) => {
  const { config, run } = fixture(t);
  assert.equal(run("--init-only").status, 0);
  const old = readFileSync(config, "utf8")
    .replace("OPENAI_API_KEY=", "OPENAI_API_KEY=private-fixture")
    .replace("https://api.openai.com/v1", "https://api.deepseek.com");
  writeFileSync(config, old);
  const check = run("--init-only");
  assert.equal(check.status, 0);
  assert.match(check.stderr, /points to DeepSeek/);
  assert.doesNotMatch(check.stderr + check.stdout, /private-fixture/);
  assert.equal(readFileSync(config, "utf8"), old);
});

test("one media key plus an optional language key reaches both Docker services", (t) => {
  const { cwd, config, run } = fixture(t);
  const env = { PATH: process.env.PATH, HOME: process.env.HOME };
  if (spawnSync("docker", ["compose", "version"], { env }).status !== 0) {
    return t.skip("Docker Compose is unavailable");
  }
  assert.equal(run("--init-only").status, 0);
  const original = readFileSync(config, "utf8");
  const compose = join(import.meta.dirname, "..", "docker-compose.selfhost.yml");
  for (const media of ["APIMART_API_KEY", "FAL_KEY"]) {
    for (const llm of [null, "OPENAI_API_KEY", "ANTHROPIC_API_KEY"]) {
      let content = original.replace(`${media}=`, `${media}=test-media`);
      if (llm) content = content.replace(`${llm}=`, `${llm}=test-llm`);
      writeFileSync(config, content);
      const result = spawnSync(
        "docker",
        ["compose", "-f", compose, "--env-file", config, "config", "--format", "json"],
        { cwd, env, encoding: "utf8" },
      );
      assert.equal(result.status, 0, result.stderr);
      const { services } = JSON.parse(result.stdout);
      for (const { environment: values } of [services.api, services.worker]) {
        for (const key of [
          "APIMART_API_KEY",
          "FAL_KEY",
          "OPENAI_API_KEY",
          "ANTHROPIC_API_KEY",
          "DEEPSEEK_API_KEY",
        ]) {
          assert.equal(values[key], key === media ? "test-media" : key === llm ? "test-llm" : "");
        }
        assert.equal(values.APIMART_BASE_URL, "https://api.apimart.ai");
        assert.equal(values.OPENAI_BASE_URL, "https://api.openai.com/v1");
        assert.equal(values.OPENAI_MODEL, "gpt-4o");
        assert.equal(values.ANTHROPIC_BASE_URL, "https://api.anthropic.com");
        assert.equal(values.ANTHROPIC_MODEL, "claude-sonnet-4-6");
      }
    }
  }
});
