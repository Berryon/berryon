import type { SignupFirstTouch } from "@repo/shared";
import { parseUserInput, parseUserOutput } from "better-auth/db";
import { serializeSigned } from "hono/utils/cookie";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as attribution from "./signup-attribution";

// Inspect auth's hook/config without initializing an adapter or querying the shared DB.
vi.mock("../db", () => ({ db: {} }));
vi.mock("better-auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("better-auth")>()),
  betterAuth: (options: unknown) => ({ options }),
}));
vi.mock("./registration-email-policy", () => ({
  getRegistrationEmailBlockReasonForSignup: vi.fn().mockResolvedValue(null),
}));

const secret = "test-secret-key-at-least-32-characters-long";
const now = new Date("2026-10-09T04:00:00.000Z");
const firstTouch: SignupFirstTouch = {
  landingPath: "/normal-map-generator",
  source: "google",
  medium: "organic",
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  utmContent: null,
};

async function signedHeaders(value: unknown, key = secret) {
  const cookie = await serializeSigned(
    attribution.SIGNUP_ATTRIBUTION_COOKIE,
    JSON.stringify(value),
    key,
  );
  return new Headers({ cookie });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("signup attribution signed cookie", () => {
  it("accepts the signed first touch and expires at seven days", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now.getTime());
    const cookie = { firstTouch, capturedAt: now.toISOString() };
    const headers = await signedHeaders(cookie);
    await expect(attribution.readSignupAttributionCookie(headers, secret)).resolves.toEqual(cookie);
    vi.spyOn(Date, "now").mockReturnValue(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    await expect(attribution.readSignupAttributionCookie(headers, secret)).resolves.toBeNull();
  });

  it("fails closed for tampered, malformed, private, and future payloads", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now.getTime());
    const cookie = { firstTouch, capturedAt: now.toISOString() };
    const headers = await signedHeaders(cookie);
    const tampered = new Headers({
      cookie: headers.get("cookie")?.replace("normal-map-generator", "image-resizer") ?? "",
    });
    const malformed = new Headers({ cookie: "berryon_signup_attribution=%E0%A4%A" });
    const extraData = await signedHeaders({ ...cookie, email: "private@gmail.com" });
    const future = await signedHeaders({
      ...cookie,
      capturedAt: new Date(now.getTime() + 1).toISOString(),
    });
    const invalidJson = new Headers({
      cookie: await serializeSigned(attribution.SIGNUP_ATTRIBUTION_COOKIE, "{", secret),
    });
    for (const input of [tampered, malformed, extraData, future, invalidJson]) {
      await expect(attribution.readSignupAttributionCookie(input, secret)).resolves.toBeNull();
    }
    await expect(
      attribution.readSignupAttributionCookie(headers, "different-secret"),
    ).resolves.toBeNull();
    await expect(attribution.readSignupAttributionCookie(undefined, secret)).resolves.toBeNull();
  });

  it("keeps production cookies host-only and accessible to every auth path", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(attribution.getSignupAttributionCookieOptions()).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
      path: "/api",
      maxAge: 604800,
    });
    vi.stubEnv("NODE_ENV", "development");
    expect(attribution.getSignupAttributionCookieOptions().secure).toBe(false);
  });
});

describe("signup creation attribution", () => {
  it.each([
    ["/callback/google", undefined, undefined, "google_oauth"],
    ["/callback/discord", undefined, undefined, "discord_oauth"],
    ["/callback/:id", { id: "google" }, undefined, "google_oauth"],
    ["/callback/:id", { id: "discord" }, undefined, "discord_oauth"],
    ["/one-tap/callback", undefined, undefined, "google_one_tap"],
    ["/sign-in/email-otp", undefined, undefined, "email_otp"],
    ["/sign-in/social", undefined, "google", "google_oauth"],
    ["/sign-in/social", undefined, "discord", "discord_oauth"],
    ["/sign-in/social", undefined, "other", "unknown"],
  ])(
    "infers %s from server context and persists explicit unknown acquisition",
    async (path, params, provider, method) => {
      await expect(
        attribution.getSignupAttributionForCreation({ path, params, body: { provider } }, secret),
      ).resolves.toEqual({ version: 1, firstTouch: null, capturedAt: null, method });
    },
  );

  it("reads request headers when endpoint headers are absent", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now.getTime());
    const cookie = { firstTouch, capturedAt: now.toISOString() };
    await expect(
      attribution.getSignupAttributionForCreation(
        {
          path: "/callback/google",
          request: new Request("https://api.berryon.ai/api/auth/callback/google", {
            headers: await signedHeaders(cookie),
          }),
        },
        secret,
      ),
    ).resolves.toEqual({ version: 1, ...cookie, method: "google_oauth" });
  });

  it.each([
    null,
    { path: "/admin/create-user" },
    { path: "/email-otp/send-verification-otp" },
    { path: "/get-session" },
  ])("omits attribution outside an actual approved creation path: %j", async (context) => {
    await expect(attribution.getSignupAttributionForCreation(context, secret)).resolves.toBeNull();
  });

  it("adds only server attribution in create.before and leaves credits/referrals unchanged", async () => {
    const { auth } = await import("../auth");
    const beforeCreate = auth.options.databaseHooks?.user?.create?.before;
    if (!beforeCreate) throw new Error("Missing create.before hook");
    const newUser = {
      id: "new-user",
      name: "New User",
      email: "new@gmail.com",
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
      credits: 0,
      referredBy: null,
    };
    const context = { path: "/sign-in/email-otp" } as Parameters<typeof beforeCreate>[1];
    await expect(beforeCreate(newUser, context)).resolves.toEqual({
      data: {
        ...newUser,
        signupAttribution: {
          version: 1,
          firstTouch: null,
          capturedAt: null,
          method: "email_otp",
        },
      },
    });
    await expect(beforeCreate(newUser)).resolves.toBeUndefined();
    await expect(
      auth.options.databaseHooks?.user?.create?.after?.(newUser, context ?? null),
    ).resolves.toBeUndefined();
    expect(auth.options.databaseHooks?.user).not.toHaveProperty("update");
    const { getRegistrationEmailBlockReasonForSignup } = await import(
      "./registration-email-policy"
    );
    const capture = vi.spyOn(attribution, "getSignupAttributionForCreation");
    vi.mocked(getRegistrationEmailBlockReasonForSignup).mockResolvedValueOnce(
      "untrusted_email_domain",
    );
    await expect(beforeCreate(newUser, context)).rejects.toThrow(
      "Please use a supported public email provider",
    );
    expect(capture).not.toHaveBeenCalled();
  });

  it("rejects client field injection and removes it from Better Auth user output", async () => {
    const { auth } = await import("../auth");
    expect(auth.options.user?.additionalFields?.signupAttribution).toEqual({
      type: "json",
      required: false,
      input: false,
      returned: false,
    });
    const record = { version: 1, firstTouch, capturedAt: now.toISOString(), method: "email_otp" };
    expect(() => parseUserInput(auth.options, { signupAttribution: record }, "create")).toThrow(
      "signupAttribution is not allowed to be set",
    );
    const publicUser = {
      id: "new-user",
      name: "New User",
      email: "new@gmail.com",
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    };
    const persistedUser = { ...publicUser, signupAttribution: record };
    expect(parseUserOutput(auth.options, persistedUser)).toEqual(publicUser);
  });
});
