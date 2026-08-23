import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "login.tsx"), "utf8");

test("login verifies Turnstile once before starting authentication", () => {
  assert.match(source, /env\.VITE_TURNSTILE_ENABLED/);
  assert.match(source, /if \(!env\.VITE_TURNSTILE_ENABLED\) return;/);
  assert.equal(source.match(/await getCaptchaToken\(\)/g)?.length, 1);
  assert.doesNotMatch(source, /x-captcha-response/);
});
