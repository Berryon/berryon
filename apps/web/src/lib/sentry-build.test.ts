import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  handleSentrySourcemapUploadError,
  loadSentryBuildEnv,
  resolveSentryRelease,
  shouldUploadSentrySourcemaps,
} from "./sentry-build";

test("build credentials load from the selected mode with exported variables taking precedence", () => {
  const directory = mkdtempSync(join(tmpdir(), "berryon-sentry-env-"));
  const keys = ["SENTRY_AUTH_TOKEN", "SENTRY_ORG", "SENTRY_PROJECT"] as const;
  const originalEnv = keys.map((key) => process.env[key]);

  try {
    for (const key of keys) Reflect.deleteProperty(process.env, key);
    writeFileSync(join(directory, ".env"), "SENTRY_PROJECT=base-project\n");
    writeFileSync(
      join(directory, ".env.production"),
      "SENTRY_AUTH_TOKEN=test-token\nSENTRY_ORG=test-org\nSENTRY_PROJECT=production-project\n",
    );
    const env = loadSentryBuildEnv("production", directory);
    assert.equal(shouldUploadSentrySourcemaps("build", env), true);
    assert.equal(env.SENTRY_PROJECT, "production-project");
    assert.equal(
      shouldUploadSentrySourcemaps("build", loadSentryBuildEnv("development", directory)),
      false,
    );

    process.env.SENTRY_PROJECT = "exported-project";
    assert.equal(loadSentryBuildEnv("production", directory).SENTRY_PROJECT, "exported-project");
  } finally {
    keys.forEach((key, index) => {
      const value = originalEnv[index];
      if (value === undefined) Reflect.deleteProperty(process.env, key);
      else process.env[key] = value;
    });
    rmSync(directory, { recursive: true, force: true });
  }
});

test("shouldUploadSentrySourcemaps only enables uploads during build with complete credentials", () => {
  const completeEnv = {
    SENTRY_AUTH_TOKEN: "token",
    SENTRY_ORG: "org",
    SENTRY_PROJECT: "project",
  };

  assert.equal(shouldUploadSentrySourcemaps("build", completeEnv), true);
  assert.equal(shouldUploadSentrySourcemaps("serve", completeEnv), false);
  assert.equal(
    shouldUploadSentrySourcemaps("build", {
      SENTRY_AUTH_TOKEN: "token",
      SENTRY_ORG: "org",
    }),
    false,
  );
});

test("resolveSentryRelease uses the app build version as the release source of truth", () => {
  const version = "2026-10-10T06:56:16.528Z";
  assert.equal(resolveSentryRelease(version), version);
});

test("handleSentrySourcemapUploadError fails the build", () => {
  const originalConsoleError = console.error;
  console.error = () => {};

  try {
    assert.throws(() => handleSentrySourcemapUploadError(new Error("upload failed")), {
      message: "upload failed",
    });
  } finally {
    console.error = originalConsoleError;
  }
});
