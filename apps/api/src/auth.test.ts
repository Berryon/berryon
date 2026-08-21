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
      endpoints: ["/email-otp/send-verification-otp", "/sign-in/social"],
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

describe("auth email OTP", () => {
  it("uses email OTP instead of magic link for passwordless auth", async () => {
    const { auth } = await import("./auth");

    const pluginIds = auth.options.plugins?.map((plugin) => plugin.id) ?? [];
    const emailOtpPlugin = auth.options.plugins?.find((plugin) => plugin.id === "email-otp");

    expect(pluginIds).toContain("email-otp");
    expect(pluginIds).not.toContain("magic-link");
    expect(emailOtpPlugin?.options).toMatchObject({
      allowedAttempts: 3,
      expiresIn: 600,
      otpLength: 6,
      storeOTP: "hashed",
    });
  });

  it("rejects new users outside the public email provider allowlist", async () => {
    const { auth } = await import("./auth");
    const beforeCreate = auth.options.databaseHooks?.user?.create?.before;
    const baseUser = {
      id: "new-user",
      name: "New User",
      emailVerified: true,
      image: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await expect(
      beforeCreate?.({ ...baseUser, email: "new@unknown-company.example" }),
    ).rejects.toThrow("Please use a supported public email provider");
    await expect(beforeCreate?.({ ...baseUser, email: "new@gmail.com" })).resolves.toBe(undefined);
  });
});

describe("auth session", () => {
  it("keeps users signed in for seven days", async () => {
    const { auth } = await import("./auth");

    expect(auth.options.session?.expiresIn).toBe(60 * 60 * 24 * 7);
  });
});

describe("auth Google One Tap", () => {
  it("registers the One Tap callback plugin when Google auth is configured", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "google-client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "google-client-secret");

    const { auth } = await import("./auth");
    const oneTapPlugin = auth.options.plugins?.find((plugin) => plugin.id === "one-tap");

    expect(oneTapPlugin).toBeDefined();
  });
});

describe("auth admin impersonation", () => {
  it("registers the admin plugin with a 30-minute impersonation session", async () => {
    const { auth } = await import("./auth");
    const adminPlugin = auth.options.plugins?.find((plugin) => plugin.id === "admin");

    expect(adminPlugin?.options).toMatchObject({
      impersonationSessionDuration: 30 * 60,
    });
  });
});
