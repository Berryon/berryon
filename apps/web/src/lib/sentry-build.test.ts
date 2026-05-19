import assert from "node:assert/strict";
import test from "node:test";
import {
  handleSentrySourcemapUploadError,
  resolveSentryRelease,
  shouldUploadSentrySourcemaps,
} from "./sentry-build";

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
  assert.equal(resolveSentryRelease("09f15280"), "09f15280");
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
