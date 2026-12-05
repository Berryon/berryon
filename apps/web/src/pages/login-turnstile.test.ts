import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

const source = readFileSync(resolve(import.meta.dirname, "login.tsx"), "utf8");

test("initial and resend forms preload and execute the email challenge only on demand", () => {
  assert.match(source, /preload\(TURNSTILE_SCRIPT_SRC, \{ as: "script" \}\)/);
  assert.equal(
    source.match(/action="email_otp_send"\s+execution="execute"\s+appearance="interaction-only"/g)
      ?.length,
    1,
  );
  assert.match(source, /sendLoginOtp\(turnstileRef.current, trimmedEmail, "login"\)/);
});

test("sending without a widget requires a keyless development or self-host build", async () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "../components/auth/email-otp-send.ts"),
    "utf8",
  );
  for (const [dev, selfHost, key, allowed] of [
    [true, false, " ", true],
    [true, false, "key", false],
    [false, true, "", true],
    [false, true, "key", false],
    [false, false, "", false],
  ] as const) {
    const calls: unknown[] = [];
    const module = { exports: {} as typeof import("../components/auth/email-otp-send") };
    const dependencies: Record<string, unknown> = {
      "@/env": { env: { VITE_TURNSTILE_SITE_KEY: key, VITE_SELF_HOST_MODE: selfHost } },
      "@/lib/auth-client": {
        authClient: {
          emailOtp: {
            sendVerificationOtp(options: unknown) {
              calls.push(options);
              return { error: null };
            },
          },
        },
      },
      "../../../marketing/lib/marketing-analytics": { trackAnalyticsEvent() {} },
    };
    runInNewContext(
      transformSync(source, {
        loader: "ts",
        format: "cjs",
        define: { "import.meta.env.DEV": String(dev) },
      }).code,
      {
        module,
        performance,
        require: (name: string) => dependencies[name],
      },
    );
    const result = await module.exports.sendLoginOtp(null, "test@gmail.com", "login");
    assert.equal(result.error?.code, allowed ? undefined : "TURNSTILE_UNAVAILABLE");
    assert.equal(calls.length, allowed ? 1 : 0);
  }
});
