import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("auth captcha protection", () => {
  it("requires Turnstile on login-start endpoints only", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "test-turnstile-secret");

    const { auth } = await import("./auth");
    const captchaPlugin = auth.options.plugins?.find((plugin) => plugin.id === "captcha");

    expect(captchaPlugin?.options).toMatchObject({
      provider: "cloudflare-turnstile",
      secretKey: "test-turnstile-secret",
      endpoints: ["/sign-in/magic-link", "/sign-in/social"],
    });
  });

  it("keeps Turnstile optional outside production", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    vi.stubEnv("NODE_ENV", "test");

    const { auth } = await import("./auth");
    const captchaPlugin = auth.options.plugins?.find((plugin) => plugin.id === "captcha");

    expect(captchaPlugin).toBeUndefined();
  });
});
