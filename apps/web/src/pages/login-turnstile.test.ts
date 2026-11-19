import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "login.tsx"), "utf8");

test("login verifies Turnstile once before starting authentication", () => {
  assert.match(source, /Boolean\(env\.VITE_TURNSTILE_SITE_KEY\)/);
  assert.doesNotMatch(source, /VITE_TURNSTILE_ENABLED/);
  assert.match(source, /quietApi\.api\["signup-rewards"\]\.prepare\.\$post/);
  assert.equal(source.match(/await getCaptchaToken\(\)/g)?.length, 1);
  assert.match(source, /const result = await authClient\.signIn\.social/);
  assert.match(source, /if \(result\.error\)/);
  assert.doesNotMatch(source, /x-captcha-response/);
});

test("login shows the Managed widget when verification starts, not as an idle blank frame", () => {
  assert.match(source, /execution="execute"\s+appearance="execute"/);
  assert.doesNotMatch(source, /appearance="always"/);
  assert.equal(source.match(/appearance="interaction-only"/g)?.length, 1);
});

test("a widget load error does not trigger a remount loop", () => {
  const errorHandler = source.slice(
    source.indexOf("const handleTurnstileError"),
    source.indexOf("const isLoading ="),
  );
  assert.doesNotMatch(errorHandler, /resetTurnstile/);
});
