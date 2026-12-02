import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

const source = readFileSync(resolve(import.meta.dirname, "login.tsx"), "utf8");

test("initial and resend forms preload and execute the email challenge only on demand", () => {
  assert.match(source, /preload\(TURNSTILE_SCRIPT_SRC, \{ as: "script" \}\)/);
  assert.equal(
    source.match(/action="email_otp_send"\s+execution="execute"\s+appearance="interaction-only"/g)
      ?.length,
    2,
  );
  assert.match(source, /sendLoginOtp\(turnstileRef.current, trimmedEmail, "login"\)/);
});
