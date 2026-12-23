import { SIGNUP_BONUS_MICRO_USD } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "./db";
import { account, balanceLedger, rewardEvents, user } from "./db/schema";
import { hashRewardIdentifier } from "./lib/reward-event-service";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "./lib/security-policy-registry";
import { ensureSignupBonusEvaluated } from "./lib/signup-bonus-service";
import { createTestUser } from "./test/setup";

const origin = "http://localhost:3000";
const signupIp = "192.0.2.24";

beforeEach(() => {
  vi.stubEnv("DISCORD_CLIENT_ID", "discord-test");
  vi.stubEnv("DISCORD_CLIENT_SECRET", "local-test-only");
  vi.resetModules();
});

afterEach(() => {
  resetSecurityPolicyProvider();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function discordLogin(email: string, verified: boolean, id = "101") {
  const { auth } = await import("./auth");
  const start = await auth.api.signInSocial({
    body: {
      provider: "discord",
      callbackURL: origin,
      errorCallbackURL: `${origin}/login`,
      disableRedirect: true,
    },
    asResponse: true,
  });
  expect(start.status).toBe(200);
  const { url } = (await start.json()) as { url: string };
  const authorization = new URL(url);
  expect(authorization.hostname).toBe("discord.com");
  expect(authorization.searchParams.get("scope")?.split(" ").sort()).toEqual(["email", "identify"]);
  expect(authorization.searchParams.get("redirect_uri")).toBe(
    `${origin}/api/auth/callback/discord`,
  );
  const callback = new URL(`${origin}/api/auth/callback/discord`);
  callback.searchParams.set("code", "fixture-code");
  callback.searchParams.set("state", authorization.searchParams.get("state")!);
  vi.stubGlobal("fetch", async (url: string | URL) => {
    switch (decodeURIComponent(String(url))) {
      case "https://discord.com/api/oauth2/token":
        return Response.json({
          access_token: "test-token",
          token_type: "Bearer",
          scope: "identify email",
        });
      case "https://discord.com/api/users/@me":
        return Response.json({
          id,
          email,
          verified,
          username: "fixture",
          avatar: null,
          discriminator: "0",
        });
      default:
        throw new Error("Unexpected OAuth HTTP request");
    }
  });
  const response = await auth.handler(
    new Request(callback, {
      headers: {
        cookie: start.headers
          .getSetCookie()
          .map((cookie) => cookie.split(";")[0])
          .join("; "),
        "cf-connecting-ip": signupIp,
      },
    }),
  );
  expect(response.status).toBe(302);
  return response.headers.get("location");
}

function evaluate(userId: string, email: string) {
  return new Hono()
    .get("/", async (c) => {
      await ensureSignupBonusEvaluated(c, userId, email);
      return c.body(null, 204);
    })
    .request("/", { headers: { "cf-connecting-ip": "192.0.2.99" } });
}

describe("Discord sign-in", () => {
  it.each([
    [undefined, undefined, false],
    ["id", undefined, false],
    [undefined, "secret", false],
    ["id", "secret", true],
  ] as const)("reports availability for credential pair %#", async (id, secret, enabled) => {
    vi.stubEnv("DISCORD_CLIENT_ID", id);
    vi.stubEnv("DISCORD_CLIENT_SECRET", secret);
    const { default: app } = await import("./index");
    const response = await app.request("/api/login-providers");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      success: true,
      data: { discord: enabled },
    });
  });

  it.each(["google", "email"])(
    "links verified Discord to the existing verified %s account only",
    async (method) => {
      const owner = await createTestUser({ email: "owner@gmail.com", emailVerified: true });
      if (method === "google") {
        await db.insert(account).values({
          id: "google-id",
          accountId: "google-sub",
          providerId: "google",
          userId: owner.id,
        });
      }
      expect(await discordLogin(owner.email, false)).toContain("error=account_not_linked");
      expect(
        await db.query.account.findFirst({ where: eq(account.providerId, "discord") }),
      ).toBeUndefined();
      expect(await discordLogin(owner.email, true)).toBe(origin);
      expect(
        await db.query.account.findFirst({ where: eq(account.providerId, "discord") }),
      ).toMatchObject({ userId: owner.id, accountId: "101" });
      expect(await db.query.user.findMany()).toHaveLength(1);
    },
  );

  it("rejects unverified Discord signups before user creation to prevent email squatting", async () => {
    const location = await discordLogin("victim@gmail.com", false, "901");
    expect(location).toContain(`${origin}/login`);
    expect(location).toContain("error=DISCORD_EMAIL_UNVERIFIED");
    expect(await db.query.user.findMany()).toHaveLength(0);
    expect(await db.query.account.findMany()).toHaveLength(0);
  });

  it("grants verified Discord signups with discord_oauth attribution and enforces the daily IP cap", async () => {
    registerSecurityPolicyProvider({
      signupRisk: {
        getSignupBonusLimits: () => ({
          dailyIpLimit: 2,
          weeklyIpLimit: 5,
          rollingDayMs: 24 * 60 * 60 * 1000,
          rollingWeekMs: 7 * 24 * 60 * 60 * 1000,
          newAccountEvaluationWindowMs: 60 * 60 * 1000,
          requireOAuthForSignupBonus: true,
        }),
      },
    });
    for (let n = 1; n <= 4; n++) {
      const email = `discord${n}@gmail.com`;
      const subject = String(100 + n);
      expect(await discordLogin(email, true, subject)).toBe(origin);
      const owner = await db.query.user.findFirst({ where: eq(user.email, email) });
      expect(owner).toMatchObject({
        emailVerified: true,
        balanceMicroUsd: 0,
        signupAttribution: { version: 1, method: "discord_oauth" },
      });
      if (!owner) throw new Error("Missing signup");
      await Promise.all([evaluate(owner.id, owner.email), evaluate(owner.id, owner.email)]);
      const granted = n <= 2;
      expect(await db.query.user.findFirst({ where: eq(user.id, owner.id) })).toMatchObject({
        emailVerified: true,
        balanceMicroUsd: granted ? SIGNUP_BONUS_MICRO_USD : 0,
      });
      expect(
        await db.query.balanceLedger.findMany({ where: eq(balanceLedger.userId, owner.id) }),
      ).toHaveLength(granted ? 1 : 0);
      expect(
        await db.query.rewardEvents.findMany({ where: eq(rewardEvents.userId, owner.id) }),
      ).toMatchObject([
        {
          ipHash: hashRewardIdentifier("192.0.2.99"),
          status: granted ? "granted" : "blocked",
          reason: granted ? null : "ip_daily_limit",
        },
      ]);
    }
  });
});
