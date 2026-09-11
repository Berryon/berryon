import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiIndexSource = readFileSync(new URL("./index.ts", import.meta.url), "utf8");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("auth trusted origins", () => {
  it.each(["production", "development"] as const)(
    "uses the CSV list in %s without changing baseURL",
    async (mode) => {
      vi.stubEnv("NODE_ENV", mode);
      vi.stubEnv("ALLOWED_ORIGINS", "https://berryon.art, https://berryon.ai");
      vi.stubEnv("FRONTEND_URL", "https://legacy.example");
      vi.stubEnv("MARKETING_URL", "https://marketing.example");
      vi.stubEnv("BETTER_AUTH_URL", "https://api.berryon.art");
      vi.resetModules();
      const { auth } = await import("./auth");
      expect(auth.options.trustedOrigins).toEqual(
        mode === "production"
          ? ["https://berryon.art", "https://berryon.ai"]
          : [
              "https://*.localhost",
              "http://*.localhost",
              "https://berryon.art",
              "https://berryon.ai",
            ],
      );
      expect(auth.options.baseURL).toBe("https://api.berryon.art");
    },
  );

  it("keeps legacy trusted origins when ALLOWED_ORIGINS is absent", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOWED_ORIGINS", undefined);
    vi.stubEnv("FRONTEND_URL", "https://legacy.example");
    vi.stubEnv("MARKETING_URL", "https://marketing.example");
    vi.resetModules();
    const { auth } = await import("./auth");
    expect(auth.options.trustedOrigins).toEqual([
      "https://legacy.example",
      "https://marketing.example",
    ]);
  });
});

describe("auth signup verification", () => {
  it("does not repeat Turnstile after the verified signup preparation flow", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "test-turnstile-secret");

    const { auth } = await import("./auth");
    const pluginIds = auth.options.plugins?.map((plugin) => String(plugin.id)) ?? [];

    expect(pluginIds).not.toContain("captcha");
  });

  it("only consumes a signup verification on POST", () => {
    expect(apiIndexSource).toMatch(/env\.NODE_ENV === "production" &&\s*c\.req\.method === "POST"/);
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
