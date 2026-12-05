import { Hono } from "hono";
import { generateCookie } from "hono/cookie";
import { type Cookie, parseCookie } from "undici";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getReferralAttributionCookieOptions,
  REFERRAL_ATTRIBUTION_COOKIE,
  readReferralAttributionCookie,
} from "../lib/referral-attribution";
import referralRoute from "./referral";
import userRoute from "./user";

// These route tests mock every database/reward dependency; no real account or credits are changed.
const mocks = vi.hoisted(() => ({
  referralCodeExists: vi.fn(),
  applyReferral: vi.fn(),
  getReferralStats: vi.fn(),
  setReferralCode: vi.fn(),
  grantQualifiedReferralRewardsForUser: vi.fn(),
  getSessionOrMock: vi.fn(),
  ensureSignupBonusEvaluated: vi.fn(),
  ensureAllCreditAllowances: vi.fn(),
  ensureDailyGranted: vi.fn(),
  ensureSubscriptionAllowance: vi.fn(),
  findUser: vi.fn(),
  findOrder: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../db")>()),
  db: {
    transaction: mocks.transaction,
    query: { user: { findFirst: mocks.findUser }, orders: { findFirst: mocks.findOrder } },
  },
}));
vi.mock("../lib/referral-service", () => ({
  referralCodeExists: mocks.referralCodeExists,
  applyReferral: mocks.applyReferral,
  getReferralStats: mocks.getReferralStats,
  setReferralCode: mocks.setReferralCode,
  grantQualifiedReferralRewardsForUser: mocks.grantQualifiedReferralRewardsForUser,
}));
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: mocks.getSessionOrMock }));
vi.mock("../lib/signup-bonus-service", () => ({
  ensureSignupBonusEvaluated: mocks.ensureSignupBonusEvaluated,
  hasSignupRewardEventCookie: () => false,
}));
vi.mock("../lib/credits-service", () => ({
  ensureAllCreditAllowances: mocks.ensureAllCreditAllowances,
  ensureDailyGranted: mocks.ensureDailyGranted,
  ensureSubscriptionAllowance: mocks.ensureSubscriptionAllowance,
}));
vi.mock("../middleware/admin", () => ({ isAdminEmail: () => false }));

const origin = "https://api.berryon.example";
const code = "NEW123XY";
const lifetimeMs = 7 * 24 * 60 * 60 * 1000;
const app = new Hono()
  .route("/api/referral", referralRoute)
  .route("/api/user", userRoute)
  .get("/api/auth/get-session", (c) =>
    c.json({ referralCode: readReferralAttributionCookie(c.req.raw.headers) }),
  );

type StoredCookie = Cookie & {
  domain: string;
  path: string;
  hostOnly: boolean;
  expiresAt: number;
};

// Model the browser rules relevant here: cookie identity, host/domain and path boundaries,
// Secure, expiry, and longest-path-first request ordering. Always ingest serialized Set-Cookie.
class BrowserCookieJar {
  private cookies = new Map<string, StoredCookie>();
  now = Date.UTC(2026, 9, 5);

  receive(response: Response, responseUrl: string) {
    const url = new URL(responseUrl);
    for (const header of response.headers.getSetCookie()) {
      const parsed = parseCookie(header);
      if (!parsed) throw new Error("Invalid Set-Cookie header");
      const domain = (parsed.domain ?? url.hostname).replace(/^\./, "").toLowerCase();
      if (url.hostname !== domain && !url.hostname.endsWith(`.${domain}`)) continue;
      if (parsed.secure && url.protocol !== "https:") continue;

      const lastSlash = url.pathname.lastIndexOf("/");
      const defaultPath = lastSlash > 0 ? url.pathname.slice(0, lastSlash) : "/";
      const path = parsed.path?.startsWith("/") ? parsed.path : defaultPath;
      let expiresAt = Number.POSITIVE_INFINITY;
      if (parsed.expires !== undefined) expiresAt = new Date(parsed.expires).getTime();
      if (parsed.maxAge !== undefined) expiresAt = this.now + parsed.maxAge * 1000;

      const key = `${parsed.name};${domain};${path}`;
      this.cookies.delete(key);
      if (expiresAt <= this.now) continue;
      this.cookies.set(key, {
        ...parsed,
        domain,
        path,
        hostOnly: parsed.domain === undefined,
        expiresAt,
      });
    }
  }

  headers(requestUrl: string): Headers {
    const url = new URL(requestUrl);
    const cookies = [...this.cookies.values()]
      .filter((cookie) => {
        const hostMatches = cookie.hostOnly
          ? url.hostname === cookie.domain
          : url.hostname === cookie.domain || url.hostname.endsWith(`.${cookie.domain}`);
        const pathMatches =
          url.pathname === cookie.path ||
          (url.pathname.startsWith(cookie.path) &&
            (cookie.path.endsWith("/") || url.pathname[cookie.path.length] === "/"));
        return (
          hostMatches &&
          pathMatches &&
          cookie.expiresAt > this.now &&
          (!cookie.secure || url.protocol === "https:")
        );
      })
      .sort((a, b) => b.path.length - a.path.length);
    const headers = new Headers();
    if (cookies.length) {
      headers.set("cookie", cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; "));
    }
    return headers;
  }
}

function seedCookie(jar: BrowserCookieJar, value: string, path: string) {
  const response = new Response(null, {
    headers: {
      "set-cookie": generateCookie(REFERRAL_ATTRIBUTION_COOKIE, value, {
        ...getReferralAttributionCookieOptions(),
        path,
      }),
    },
  });
  jar.receive(response, `${origin}/api/auth/get-session`);
}

async function capture(jar: BrowserCookieJar, referralCode = code.toLowerCase()) {
  const url = `${origin}/api/referral/capture`;
  const headers = jar.headers(url);
  headers.set("content-type", "application/json");
  const response = await app.request(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ code: referralCode }),
  });
  jar.receive(response, url);
  return response;
}

async function consume(jar: BrowserCookieJar) {
  const url = `${origin}/api/user/me`;
  const response = await app.request(url, { headers: jar.headers(url) });
  jar.receive(response, url);
  return response;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NODE_ENV", "production");
  mocks.referralCodeExists.mockResolvedValue(true);
  mocks.getSessionOrMock.mockResolvedValue({
    user: { id: "signup-user", email: "signup@example.com" },
  });
  mocks.transaction.mockImplementation(async (callback: (tx: object) => Promise<void>) =>
    callback({}),
  );
  mocks.findUser.mockResolvedValue({
    id: "signup-user",
    timezone: "UTC",
    planTier: "free",
    subscriptionStatus: "inactive",
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("referral cookie capture and user consumption", () => {
  it("reaches auth and user API routes while respecting host, path, Secure and expiry", async () => {
    const jar = new BrowserCookieJar();
    expect((await capture(jar, `  ${code.toLowerCase()}  `)).status).toBe(200);
    expect(mocks.referralCodeExists).toHaveBeenCalledWith(code);
    expect(mocks.applyReferral).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();

    const authResponse = await app.request(`${origin}/api/auth/get-session`, {
      headers: jar.headers(`${origin}/api/auth/get-session`),
    });
    await expect(authResponse.json()).resolves.toEqual({ referralCode: code });
    expect(readReferralAttributionCookie(jar.headers(`${origin}/api/user/me`))).toBe(code);
    expect(readReferralAttributionCookie(jar.headers(`${origin}/api`))).toBe(code);
    for (const url of [
      `${origin}/api-other`,
      `${origin}/api-other/user/me`,
      `${origin}/`,
      `${origin}/pricing`,
      "https://berryon.example/api/user/me",
      "https://child.api.berryon.example/api/user/me",
      "http://api.berryon.example/api/user/me",
    ]) {
      expect(jar.headers(url).has("cookie"), url).toBe(false);
    }

    jar.now += lifetimeMs - 1;
    expect(readReferralAttributionCookie(jar.headers(`${origin}/api/user/me`))).toBe(code);
    jar.now += 1;
    expect(jar.headers(`${origin}/api/user/me`).has("cookie")).toBe(false);
  });

  it("recaptures over a legacy cookie without letting its more specific path win", async () => {
    const jar = new BrowserCookieJar();
    seedCookie(jar, "OLD123XY", "/api/auth");
    expect(readReferralAttributionCookie(jar.headers(`${origin}/api/auth/get-session`))).toBe(
      "OLD123XY",
    );
    expect(jar.headers(`${origin}/api/user/me`).has("cookie")).toBe(false);

    expect((await capture(jar)).status).toBe(200);
    expect(jar.headers(`${origin}/api/auth/get-session`).get("cookie")).toBe(
      `${REFERRAL_ATTRIBUTION_COOKIE}=${code}`,
    );
    expect((await consume(jar)).status).toBe(200);
    expect(mocks.applyReferral).toHaveBeenCalledExactlyOnceWith("signup-user", code);
    expect(jar.headers(`${origin}/api/auth/get-session`).has("cookie")).toBe(false);
    expect(jar.headers(`${origin}/api/user/me`).has("cookie")).toBe(false);
    expect((await consume(jar)).status).toBe(200);
    expect(mocks.applyReferral).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])(
    "clears both cookie scopes after consumption, including apply failure=%s",
    async (applyFails) => {
      const jar = new BrowserCookieJar();
      expect((await capture(jar)).status).toBe(200);
      // A stale response or older tab may introduce a legacy cookie after capture.
      seedCookie(jar, "OLD123XY", "/api/auth");
      expect(readReferralAttributionCookie(jar.headers(`${origin}/api/auth/get-session`))).toBe(
        "OLD123XY",
      );
      const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        if (applyFails) mocks.applyReferral.mockRejectedValueOnce(new Error("Already referred"));
        const response = await consume(jar);
        expect(response.status).toBe(200);
        expect(mocks.applyReferral).toHaveBeenCalledExactlyOnceWith("signup-user", code);
        expect(response.headers.getSetCookie().map((header) => parseCookie(header)?.path)).toEqual([
          "/api",
          "/api/auth",
        ]);
        expect(jar.headers(`${origin}/api/user/me`).has("cookie")).toBe(false);
        expect(jar.headers(`${origin}/api/auth/get-session`).has("cookie")).toBe(false);
      } finally {
        errorLog.mockRestore();
      }
    },
  );

  it("rejects invalid capture without replacing or clearing existing attribution", async () => {
    const jar = new BrowserCookieJar();
    seedCookie(jar, "OLD123XY", "/api/auth");
    seedCookie(jar, "KEPT12XY", "/api");
    const before = jar.headers(`${origin}/api/auth/get-session`).get("cookie");
    mocks.referralCodeExists.mockResolvedValue(false);

    const response = await capture(jar, "NOPE1234");
    expect(response.status).toBe(400);
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(jar.headers(`${origin}/api/auth/get-session`).get("cookie")).toBe(before);
    for (const mutation of [
      mocks.applyReferral,
      mocks.setReferralCode,
      mocks.grantQualifiedReferralRewardsForUser,
      mocks.ensureSignupBonusEvaluated,
      mocks.transaction,
    ]) {
      expect(mutation).not.toHaveBeenCalled();
    }
  });
});
