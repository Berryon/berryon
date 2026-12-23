import { eq } from "drizzle-orm";
import { serializeSigned } from "hono/utils/cookie";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("auth trusted origins", () => {
  it.each(["production", "development"] as const)(
    "uses the CSV list in %s and derives production API hosts",
    async (mode) => {
      vi.stubEnv("NODE_ENV", mode);
      vi.stubEnv("ALLOWED_ORIGINS", "https://berryon.ai");
      vi.stubEnv("FRONTEND_URL", "https://legacy.example");
      vi.stubEnv("MARKETING_URL", "https://marketing.example");
      vi.stubEnv("BETTER_AUTH_URL", "https://api.berryon.ai");
      vi.resetModules();
      const { auth } = await import("./auth");
      expect(auth.options.trustedOrigins).toEqual(
        mode === "production"
          ? ["https://berryon.ai"]
          : ["https://*.localhost", "http://*.localhost", "https://berryon.ai"],
      );
      expect(auth.options.baseURL).toEqual(
        mode === "production"
          ? { allowedHosts: ["api.berryon.ai"], protocol: "https" }
          : "https://api.berryon.ai",
      );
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
  it("does not require an auth CAPTCHA plugin", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "test-turnstile-secret");

    const { auth } = await import("./auth");
    const pluginIds = auth.options.plugins?.map((plugin) => String(plugin.id)) ?? [];

    expect(pluginIds).not.toContain("captcha");
  });

  it("passes Google, One Tap and email auth requests without a signup verification cookie", async () => {
    const { default: app } = await import("./index");
    const { auth } = await import("./auth");
    const { env } = await import("./env");
    const originalMode = env.NODE_ENV;
    const originalKey = env.TURNSTILE_SECRET_KEY;
    const handler = vi.spyOn(auth, "handler").mockResolvedValue(new Response("auth reached"));
    env.NODE_ENV = "production";
    env.TURNSTILE_SECRET_KEY = "test-secret";
    try {
      for (const path of ["sign-in/social", "one-tap/callback", "sign-in/email-otp"]) {
        const response = await app.request(`/api/auth/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.249" },
          body: JSON.stringify({ email: "new@gmail.com", provider: "google" }),
        });
        expect(response.status).toBe(200);
      }
      expect(handler).toHaveBeenCalledTimes(3);
    } finally {
      handler.mockRestore();
      env.NODE_ENV = originalMode;
      env.TURNSTILE_SECRET_KEY = originalKey;
    }
  });
});

describe("auth email OTP", () => {
  let client = 0; // Independent HTTP clients for verification cases within the same rate-limit window.
  const send = async (email: string, token?: string, path = "email-otp/send-verification-otp") => {
    const { auth } = await import("./auth");
    const { env } = await import("./env");
    return auth.handler(
      new Request(`${env.BETTER_AUTH_URL}/api/auth/${path}`, {
        method: "POST",
        headers: {
          "x-forwarded-for": `192.0.2.${++client}`,
          origin: env.FRONTEND_URL,
          "content-type": "application/json",
          ...(token && { "CF-Turnstile-Response": token }),
        },
        body: JSON.stringify({ email, type: "sign-in" }),
      }),
    );
  };

  it.each([
    ["development", "", "INVALID_EMAIL"],
    ["development", "unit-secret", "TURNSTILE_REQUIRED"],
    ["production", "", "TURNSTILE_REQUIRED"],
  ] as const)("applies the %s OTP policy with key %s", async (mode, secret, code) => {
    vi.stubEnv("NODE_ENV", mode);
    vi.stubEnv("TURNSTILE_SECRET_KEY", secret);
    const policy = vi.spyOn(
      await import("./lib/registration-email-policy"),
      "isNewRegistrationEmailBlocked",
    );
    const response = await send("alice@gmail");
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code });
    expect(policy).not.toHaveBeenCalled();
  });

  it.each(["invalid-input-secret", "missing-input-secret"])(
    "classifies %s as unavailable",
    async (code) => {
      vi.stubEnv("TURNSTILE_SECRET_KEY", "unit-secret");
      vi.stubGlobal("fetch", async () => Response.json({ success: false, "error-codes": [code] }));
      const response = await send("otp@gmail.com", "token");
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({ code: "TURNSTILE_UNAVAILABLE" });
    },
  );

  it("keeps an issued code intact when resend verification fails", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "unit-secret");
    const { env } = await import("./env");
    const email = "otp-test@gmail.com";
    const siteverify = vi.fn().mockImplementation(async () =>
      Response.json({
        success: true,
        hostname: new URL(env.FRONTEND_URL).hostname,
        action: "email_otp_send",
      }),
    );
    vi.stubGlobal("fetch", siteverify);
    const delivery = vi
      .spyOn(await import("./lib/transactional-email"), "sendEmail")
      .mockResolvedValue();
    const { db } = await import("./db");
    expect((await send(email, "first")).status).toBe(200);
    const prior = await db.query.verification.findMany();
    expect(prior).toHaveLength(1);
    const missing = await send(email);
    expect(missing.status).toBe(400);
    expect(await missing.json()).toMatchObject({ code: "TURNSTILE_REQUIRED" });
    expect(siteverify).toHaveBeenCalledTimes(1);
    for (const failure of [
      { success: false, "error-codes": ["timeout-or-duplicate"] },
      { success: false, "error-codes": ["invalid-input-response"] },
      { success: true, hostname: "unrelated.example", action: "email_otp_send" },
      { success: true, hostname: new URL(env.FRONTEND_URL).hostname, action: "signup" },
    ]) {
      siteverify.mockResolvedValueOnce(Response.json(failure));
      const response = await send(email, "rejected");
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ code: "TURNSTILE_INVALID" });
    }
    expect(await db.query.verification.findMany()).toEqual(prior);
    expect(delivery).toHaveBeenCalledTimes(1);
    expect((await send(email, "fresh")).status).toBe(200);
    expect(delivery).toHaveBeenCalledTimes(2);
  });

  it("requires verification on every code delivery endpoint and fails closed without a secret", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    for (const path of [
      "email-otp/request-password-reset",
      "forget-password/email-otp",
      "email-otp/request-email-change",
    ]) {
      const response = await send("bound@gmail.com", undefined, path);
      expect(await response.json()).toMatchObject({ code: "TURNSTILE_REQUIRED" });
    }
    const response = await send("bound@gmail.com", "unverified");
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "TURNSTILE_UNAVAILABLE" });
  });

  it("preserves registration policy and existing accounts on legacy domains during send", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "unit-secret");
    const { registerSecurityPolicyProvider, resetSecurityPolicyProvider } = await import(
      "./lib/security-policy-registry"
    );
    registerSecurityPolicyProvider({
      signupRisk: {
        getRegistrationEmailBlockReason: (email) =>
          email.toLowerCase().endsWith("@gmail.com") ? null : "untrusted_email_domain",
      },
    });
    try {
      const { env } = await import("./env");
      vi.stubGlobal("fetch", async () =>
        Response.json({
          success: true,
          hostname: new URL(env.FRONTEND_URL).hostname,
          action: "email_otp_send",
        }),
      );
      const delivery = vi
        .spyOn(await import("./lib/transactional-email"), "sendEmail")
        .mockResolvedValue();
      const { createTestUser } = await import("./test/setup");
      await createTestUser({ email: "legacy@company.example" });
      const response = await send("new@company.example", "verified");
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ code: "EMAIL_DOMAIN_NOT_ALLOWED" });
      expect(delivery).not.toHaveBeenCalled();
      expect((await send("Legacy@company.example", "another")).status).toBe(200);
      expect(delivery).toHaveBeenCalledTimes(1);
    } finally {
      resetSecurityPolicyProvider();
    }
  });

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

  it("rejects new users outside a registered email provider allowlist", async () => {
    const { registerSecurityPolicyProvider, resetSecurityPolicyProvider } = await import(
      "./lib/security-policy-registry"
    );
    registerSecurityPolicyProvider({
      signupRisk: {
        getRegistrationEmailBlockReason: (email) =>
          email.toLowerCase().endsWith("@gmail.com") ? null : "untrusted_email_domain",
      },
    });
    try {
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
      await expect(beforeCreate?.({ ...baseUser, email: "new@gmail.com" })).resolves.toBe(
        undefined,
      );
    } finally {
      resetSecurityPolicyProvider();
    }
  });
});

describe("auth signup attribution persistence", () => {
  it("inserts the signed first touch once and never overwrites it on an existing-user login", async () => {
    const { auth } = await import("./auth");
    const { db } = await import("./db");
    const { user } = await import("./db/schema");
    const { env } = await import("./env");
    const { SIGNUP_ATTRIBUTION_COOKIE } = await import("./lib/signup-attribution");
    const email = "attribution-new@gmail.com";
    const firstTouch = {
      landingPath: "/normal-map-generator",
      source: "google",
      medium: "organic",
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      utmContent: null,
    };
    const capturedAt = new Date(Date.now() - 1000).toISOString();
    const cookie = await serializeSigned(
      SIGNUP_ATTRIBUTION_COOKIE,
      JSON.stringify({ firstTouch, capturedAt }),
      env.BETTER_AUTH_SECRET,
    );
    const otp = await auth.api.createVerificationOTP({ body: { email, type: "sign-in" } });
    const response = await auth.handler(
      new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-in/email-otp`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: env.FRONTEND_URL, cookie },
        body: JSON.stringify({ email, otp, name: "New User" }),
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).not.toHaveProperty("user.signupAttribution");
    const created = await db.query.user.findFirst({ where: eq(user.email, email) });
    expect(created?.signupAttribution).toEqual({
      version: 1,
      firstTouch,
      capturedAt,
      method: "email_otp",
    });
    expect(created).toMatchObject({
      credits: 0,
      dailyBalance: 0,
      subscriptionBalance: 0,
      permanentBalance: 0,
      referredBy: null,
    });

    const replacementCookie = await serializeSigned(
      SIGNUP_ATTRIBUTION_COOKIE,
      JSON.stringify({ firstTouch: { ...firstTouch, source: "chatgpt" }, capturedAt }),
      env.BETTER_AUTH_SECRET,
    );
    const loginOtp = await auth.api.createVerificationOTP({ body: { email, type: "sign-in" } });
    const login = await auth.handler(
      new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-in/email-otp`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: env.FRONTEND_URL,
          cookie: replacementCookie,
        },
        body: JSON.stringify({ email, otp: loginOtp }),
      }),
    );
    expect(login.status).toBe(200);
    expect(await login.json()).not.toHaveProperty("user.signupAttribution");
    const existing = await db.query.user.findFirst({ where: eq(user.email, email) });
    expect(existing?.id).toBe(created?.id);
    expect(existing?.signupAttribution).toEqual(created?.signupAttribution);
  });

  it("rejects client-supplied attribution before inserting a user", async () => {
    const { auth } = await import("./auth");
    const { db } = await import("./db");
    const { user } = await import("./db/schema");
    const { env } = await import("./env");
    const email = "attribution-injection@gmail.com";
    const otp = await auth.api.createVerificationOTP({ body: { email, type: "sign-in" } });
    const response = await auth.handler(
      new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-in/email-otp`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: env.FRONTEND_URL },
        body: JSON.stringify({ email, otp, signupAttribution: { method: "google_oauth" } }),
      }),
    );
    expect(response.status).toBe(400);
    expect(await db.query.user.findFirst({ where: eq(user.email, email) })).toBeUndefined();
  });
});

describe("auth session", () => {
  it("resolves concurrent OAuth requests per host without a fixed baseURL", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOWED_ORIGINS", "https://berryon.ai,https://berryon.ai");
    vi.stubEnv("BETTER_AUTH_URL", undefined);
    vi.stubEnv("PORTLESS_URL", undefined);
    vi.stubEnv("GOOGLE_CLIENT_ID", "test-google-client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-google-client-secret");
    vi.resetModules();
    const { auth } = await import("./auth");
    await Promise.all(
      ["berryon.ai", "berryon.ai"].map(async (domain) => {
        const response = await auth.handler(
          new Request(`https://api.${domain}/api/auth/sign-in/social`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              origin: `https://${domain}`,
              "X-Berryon-First-Touch": JSON.stringify({
                landingPath: "/",
                source: "direct",
                medium: "direct",
                utmSource: null,
                utmMedium: null,
                utmContent: null,
                utmCampaign: null,
              }),
              host: `api.${domain}`,
            },
            body: JSON.stringify({
              provider: "google",
              callbackURL: `https://${domain}/oauth-callback`,
              disableRedirect: true,
            }),
          }),
        );
        expect(response.status).toBe(200);
        const data = (await response.json()) as { url: string };
        expect(new URL(data.url).searchParams.get("redirect_uri")).toBe(
          `https://api.${domain}/api/auth/callback/google`,
        );
        expect(
          response.headers.getSetCookie().some((c) => c.startsWith("berryon_signup_attribution=")),
        ).toBe(true);
        expect(response.headers.get("set-cookie")).toContain("__Secure-");
        expect(response.headers.get("set-cookie")).toContain("Secure");
        expect(response.headers.get("set-cookie")).not.toMatch(/domain=/i);
        expect(
          await auth.api.getSession({ headers: new Headers({ host: `api.${domain}` }) }),
        ).toBeNull();
      }),
    );
    await expect(
      auth.handler(
        new Request("https://api.evil.example/api/auth/get-session", {
          headers: { "x-forwarded-host": "api.berryon.ai" },
        }),
      ),
    ).rejects.toThrow("not in the allowed hosts list");
  });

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
