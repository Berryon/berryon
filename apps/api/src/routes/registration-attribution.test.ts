import { SIGNUP_ATTRIBUTION_MAX_AGE_SECONDS, type SignupFirstTouch } from "@repo/shared";
import { Hono } from "hono";
import { serializeSigned } from "hono/utils/cookie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../env";
import { AUTH_IP_LIMIT, resetRateLimitStore } from "../lib/rate-limit";
import { readSignupAttributionCookie, SIGNUP_ATTRIBUTION_COOKIE } from "../lib/signup-attribution";
import { ipRateLimit } from "../middleware/rate-limit";
import registrationAttributionRoute from "./registration-attribution";

const firstTouch: SignupFirstTouch = {
  landingPath: "/normal-map-generator",
  source: "google",
  medium: "organic",
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  utmContent: null,
};
const now = new Date("2026-10-09T04:00:00.000Z");
const app = new Hono()
  .use("/api/registration-attribution/*", ipRateLimit("registration-attribution", AUTH_IP_LIMIT))
  .use("/api/auth/*", ipRateLimit("auth", AUTH_IP_LIMIT))
  .post("/api/auth/unit", (c) => c.json({ reached: true }))
  .route("/api/registration-attribution", registrationAttributionRoute);

function capture(body: unknown = { firstTouch }, cookie?: string) {
  return app.request("/api/registration-attribution/capture", {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  resetRateLimitStore();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("registration attribution capture", () => {
  it("captures anonymously with a server timestamp and host-only signed cookie", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = await capture();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, data: { captured: true } });
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("Path=/api");
    expect(setCookie).toContain("Max-Age=604800");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).not.toMatch(/domain=/i);
    await expect(
      readSignupAttributionCookie(
        new Headers({ cookie: setCookie.split(";")[0] }),
        env.BETTER_AUTH_SECRET,
      ),
    ).resolves.toEqual({ firstTouch, capturedAt: now.toISOString() });
  });

  it("keeps the first valid touch without extending its expiry", async () => {
    const initial = await capture();
    const cookie = initial.headers.get("set-cookie")?.split(";")[0];
    const response = await capture({ firstTouch: { ...firstTouch, source: "chatgpt" } }, cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it.each(["expired", "tampered"])("replaces a %s cookie with a fresh capture", async (kind) => {
    const cookie = await serializeSigned(
      SIGNUP_ATTRIBUTION_COOKIE,
      JSON.stringify({
        firstTouch,
        capturedAt: new Date(
          now.getTime() - SIGNUP_ATTRIBUTION_MAX_AGE_SECONDS * 1000,
        ).toISOString(),
      }),
      kind === "tampered" ? "wrong-secret" : env.BETTER_AUTH_SECRET,
    );
    const response = await capture({ firstTouch: { ...firstTouch, source: "chatgpt" } }, cookie);
    expect(response.status).toBe(200);
    const replacement = response.headers.get("set-cookie")?.split(";")[0] ?? "";
    await expect(
      readSignupAttributionCookie(new Headers({ cookie: replacement }), env.BETTER_AUTH_SECRET),
    ).resolves.toEqual({
      firstTouch: { ...firstTouch, source: "chatgpt" },
      capturedAt: now.toISOString(),
    });
  });

  it.each([
    { firstTouch, email: "private@gmail.com" },
    { firstTouch, capturedAt: now.toISOString() },
    { firstTouch: { ...firstTouch, referrer: "https://google.com/search?q=private" } },
    { firstTouch: { ...firstTouch, landingPath: "/normal-map-generator?email=private@gmail.com" } },
    { firstTouch: { ...firstTouch, utmCampaign: "arbitrary-private-value" } },
    { firstTouch: { ...firstTouch, source: "arbitrary-provider" } },
  ])("rejects non-allowlisted acquisition data: %j", async (body) => {
    const response = await capture(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ success: false, error: { code: "BAD_REQUEST" } });
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("uses its own auth-sized IP bucket", async () => {
    for (let index = 0; index < AUTH_IP_LIMIT.maxRequests; index += 1) {
      expect((await capture()).status).toBe(200);
    }
    expect((await capture()).status).toBe(429);
    expect((await app.request("/api/auth/unit", { method: "POST" })).status).toBe(200);
  });
});
