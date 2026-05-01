import assert from "node:assert/strict";
import test from "node:test";
import { hasNewAppVersion, shouldCheckAppVersion } from "./app-version";

test("hasNewAppVersion: reports an update when remote version differs", () => {
  assert.equal(hasNewAppVersion("abc1234", { version: "def5678" }), true);
});

test("hasNewAppVersion: ignores empty or matching remote versions", () => {
  assert.equal(hasNewAppVersion("abc1234", { version: "abc1234" }), false);
  assert.equal(hasNewAppVersion("abc1234", { version: "" }), false);
  assert.equal(hasNewAppVersion("", { version: "def5678" }), false);
});

test("shouldCheckAppVersion: throttles repeated checks", () => {
  const minIntervalMs = 60_000;

  assert.equal(shouldCheckAppVersion(120_000, null, minIntervalMs), true);
  assert.equal(shouldCheckAppVersion(120_000, 90_001, minIntervalMs), false);
  assert.equal(shouldCheckAppVersion(120_000, 60_000, minIntervalMs), true);
});
