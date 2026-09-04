import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "login.tsx"), "utf8");

test("login verifies Turnstile once before starting authentication", () => {
  assert.match(source, /Boolean\(env\.VITE_TURNSTILE_SITE_KEY\)/);
  assert.doesNotMatch(source, /VITE_TURNSTILE_ENABLED/);
  assert.match(source, /api\.api\["signup-rewards"\]\.prepare\.\$post/);
  assert.equal(source.match(/await getCaptchaToken\(\)/g)?.length, 1);
  assert.match(source, /const result = await authClient\.signIn\.social/);
  assert.match(source, /if \(result\.error\)/);
  assert.doesNotMatch(source, /x-captcha-response/);
});

test("login keeps the Managed widget visible without gating OTP verification again", () => {
  assert.equal(source.match(/appearance="always"/g)?.length, 1);
  assert.equal(source.match(/appearance="interaction-only"/g)?.length, 1);
});

test("a widget load error does not trigger a remount loop", () => {
  const errorHandler = source.slice(
    source.indexOf("const handleTurnstileError"),
    source.indexOf("const isLoading ="),
  );
  assert.doesNotMatch(errorHandler, /resetTurnstile/);
});
