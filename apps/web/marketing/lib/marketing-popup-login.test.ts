import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  getResendSecondsRemaining,
  isCurrentAuthAttempt,
  isTrustedOAuthCallback,
} from "./marketing-popup-login";

const helperSource = readFileSync(resolve(import.meta.dirname, "marketing-popup-login.ts"), "utf8");
const modalSource = readFileSync(
  resolve(import.meta.dirname, "../components/marketing/MarketingAuthModal.tsx"),
  "utf8",
);
const callbackSource = readFileSync(
  resolve(import.meta.dirname, "../../src/pages/oauth-callback.tsx"),
  "utf8",
);

test("closing or replacing an auth request invalidates its late result", () => {
  const controller = new AbortController();

  assert.equal(isCurrentAuthAttempt(4, 4, controller.signal), true);
  controller.abort();
  assert.equal(isCurrentAuthAttempt(4, 4, controller.signal), false);
  assert.equal(isCurrentAuthAttempt(5, 4), false);
});

test("resend cooldown has stable second boundaries", () => {
  assert.equal(getResendSecondsRemaining(60_000, 30_000), 30);
  assert.equal(getResendSecondsRemaining(60_000, 59_001), 1);
  assert.equal(getResendSecondsRemaining(60_000, 60_001), 0);
});

test("late OAuth messages cannot cross popup attempts", () => {
  const popup = {} as Window;
  const validMessage = {
    data: { type: "oauth-callback", success: true },
    origin: "https://berryon.ai",
    source: popup,
  };

  assert.equal(isTrustedOAuthCallback(validMessage, "https://berryon.ai", popup), true);
  assert.equal(
    isTrustedOAuthCallback({ ...validMessage, source: {} as Window }, validMessage.origin, popup),
    false,
  );
  assert.equal(
    isTrustedOAuthCallback(
      { ...validMessage, origin: "https://attacker.test" },
      validMessage.origin,
      popup,
    ),
    false,
  );
});

test("modal wires OTP, Turnstile reset, and guarded completion into the live flow", () => {
  assert.match(helperSource, /from "@\/lib\/auth-client"/);
  assert.match(helperSource, /callbackURL: `\$\{window\.location\.origin\}\/oauth-callback`/);
  assert.match(callbackSource, /type: "oauth-callback", success: true/);
  assert.match(modalSource, /authClient\.emailOtp\.sendVerificationOtp/);
  assert.match(modalSource, /authClient\.signIn\.emailOtp/);
  assert.match(modalSource, /turnstileRef\.current\?\.reset\(\)/);
  assert.match(modalSource, /handleAuthenticated\(attempt\)/);
  assert.match(modalSource, /resendDisabled/);
  assert.match(modalSource, /useEffect\(\(\) => cancelEmailAuth, \[cancelEmailAuth\]\)/);
  assert.match(modalSource, /aria-labelledby="marketing-auth-title"/);
  assert.match(modalSource, /aria-describedby="marketing-auth-description"/);
});
