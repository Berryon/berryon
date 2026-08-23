import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "login.tsx"), "utf8");

test("login verifies Turnstile once before starting authentication", () => {
  assert.equal(source.match(/await getCaptchaToken\(\)/g)?.length, 1);
  assert.doesNotMatch(source, /x-captcha-response/);
});

test("login keeps the Managed widget visible without gating OTP verification again", () => {
  assert.equal(source.match(/appearance="always"/g)?.length, 1);
  assert.equal(source.match(/appearance="interaction-only"/g)?.length, 1);
});
