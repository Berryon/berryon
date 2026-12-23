import { SIGNUP_BONUS_MICRO_USD } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { account, balanceLedger, rewardEvents, user } from "../../db/schema";
import { createTestUser as createBaseTestUser } from "../../test/setup";
import { addBalance } from "../balance-service";
import { DEVICE_ID_COOKIE } from "../device-identity";
import { canonicalizeEmailForReward } from "../email-risk";
import { hashRewardIdentifier, SIGNUP_REWARD_EVENT_COOKIE } from "../reward-event-service";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "../security-policy-registry";
import { ensureSignupBonusEvaluated } from "../signup-bonus-service";

const DEFAULT_OAUTH_ATTRIBUTION = {
  version: 1 as const,
  firstTouch: null,
  capturedAt: null,
  method: "google_oauth" as const,
};

const RESTRICTED_SIGNUP_BONUS_LIMITS = {
  dailyIpLimit: 2,
  weeklyIpLimit: 5,
  rollingDayMs: 24 * 60 * 60 * 1000,
  rollingWeekMs: 7 * 24 * 60 * 60 * 1000,
  newAccountEvaluationWindowMs: 60 * 60 * 1000,
  requireOAuthForSignupBonus: true,
};

afterEach(() => {
  resetSecurityPolicyProvider();
  vi.useRealTimers();
});

function createTestUser(overrides?: Parameters<typeof createBaseTestUser>[0]) {
  return createBaseTestUser({
    signupAttribution: DEFAULT_OAUTH_ATTRIBUTION,
    ...overrides,
    email:
      overrides?.email ??
      `signup-reward-${Date.now()}-${Math.random().toString(36).slice(2)}@gmail.com`,
  });
}

function createTestApp(userId: string, email: string) {
  return new Hono().get("/evaluate", async (c) => {
    await ensureSignupBonusEvaluated(c, userId, email);
    return c.json({ ok: true });
  });
}

async function createPendingSignupRewardEvent(input: { email?: string; ip?: string }) {
  const [event] = await db
    .insert(rewardEvents)
    .values({
      type: "signup_bonus",
      status: "pending",
      amount: 0,
      emailHash: input.email ? hashRewardIdentifier(canonicalizeEmailForReward(input.email)) : null,
      ipHash: hashRewardIdentifier(input.ip ?? "203.0.113.10"),
    })
    .returning();

  if (!event) {
    throw new Error("Failed to create test reward event");
  }

  return event;
}

async function createGrantedSignupRewardEvent(input: {
  userId: string;
  ipHash: string;
  createdAt?: Date;
  qualifiedAt?: Date;
}) {
  const createdAt = input.createdAt ?? new Date();
  const qualifiedAt = input.qualifiedAt ?? createdAt;

  await db.insert(rewardEvents).values({
    type: "signup_bonus",
    status: "granted",
    amount: 0,
    userId: input.userId,
    ipHash: input.ipHash,
    qualifiedAt,
    createdAt,
    updatedAt: qualifiedAt,
  });
}

async function getUserBalance(userId: string) {
  const [row] = await db.select().from(user).where(eq(user.id, userId));
  return row?.balanceMicroUsd;
}

async function getSignupBonusRecords(userId: string) {
  return db.select().from(balanceLedger).where(eq(balanceLedger.userId, userId));
}

describe("ensureSignupBonusEvaluated", () => {
  it("grants a Google signup once across parallel requests and a later login without prepare", async () => {
    const testUser = await createTestUser({
      email: "new-direct@gmail.com",
      balanceMicroUsd: 0,
    });

    await db.insert(account).values({
      id: "google-link",
      accountId: "google-subject",
      providerId: "google",
      userId: testUser.id,
    });
    const app = createTestApp(testUser.id, testUser.email);
    await Promise.all([
      app.request("/evaluate", { headers: { "cf-connecting-ip": "203.0.113.9" } }),
      app.request("/evaluate", { headers: { "cf-connecting-ip": "203.0.113.9" } }),
    ]);
    expect(await getUserBalance(testUser.id)).toBe(SIGNUP_BONUS_MICRO_USD);
    expect(await getSignupBonusRecords(testUser.id)).toHaveLength(1);
    const [event] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.userId, testUser.id));
    expect(event).toMatchObject({ status: "granted", reason: null });
    await app.request("/evaluate", { headers: { "cf-connecting-ip": "203.0.113.91" } });
    expect(await getUserBalance(testUser.id)).toBe(SIGNUP_BONUS_MICRO_USD);
    expect(await getSignupBonusRecords(testUser.id)).toHaveLength(1);
  });

  it("does not backfill historical accounts or previously blocked signup rewards", async () => {
    const old = await createTestUser({ balanceMicroUsd: 0 });
    await db
      .update(user)
      .set({ createdAt: new Date(Date.now() - 86400000) })
      .where(eq(user.id, old.id));
    const blocked = await createTestUser({ balanceMicroUsd: 0 });
    await db.insert(rewardEvents).values({
      userId: blocked.id,
      type: "signup_bonus",
      status: "blocked",
      reason: "missing_signup_verification",
    });
    for (const account of [old, blocked]) {
      await createTestApp(account.id, account.email).request("/evaluate");
      expect(await getUserBalance(account.id)).toBe(0);
      expect(await getSignupBonusRecords(account.id)).toHaveLength(0);
    }
  });

  it("grants signup bonus immediately when a valid pending reward event exists", async () => {
    const testUser = await createTestUser({
      email: "creator@gmail.com",
      balanceMicroUsd: 0,
    });
    const event = await createPendingSignupRewardEvent({
      email: testUser.email,
      ip: "203.0.113.10",
    });

    const res = await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=${event.id}`,
        "cf-connecting-ip": "203.0.113.10",
      },
    });

    expect(res.status).toBe(200);
    expect(await getUserBalance(testUser.id)).toBe(SIGNUP_BONUS_MICRO_USD);

    const records = await getSignupBonusRecords(testUser.id);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      type: "signup_bonus",
      amountMicroUsd: SIGNUP_BONUS_MICRO_USD,
      balanceBeforeMicroUsd: 0,
      balanceAfterMicroUsd: SIGNUP_BONUS_MICRO_USD,
    });
    expect(records[0]?.metadata).toMatchObject({
      rewardEventId: event.id,
      ipHash: hashRewardIdentifier("203.0.113.10"),
    });

    const [updatedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.id, event.id));
    expect(updatedEvent).toMatchObject({
      status: "granted",
      userId: testUser.id,
      amount: 0,
      metadata: { amountMicroUsd: SIGNUP_BONUS_MICRO_USD },
      ipHash: hashRewardIdentifier("203.0.113.10"),
    });
    expect(res.headers.get("set-cookie")).toContain(`${SIGNUP_REWARD_EVENT_COOKIE}=`);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("blocks when same IP hash already has 2 granted signup bonuses in rolling 24 hours without prepare", async () => {
    registerSecurityPolicyProvider({
      signupRisk: { getSignupBonusLimits: () => RESTRICTED_SIGNUP_BONUS_LIMITS },
    });
    const ip = "203.0.113.20";
    const ipHash = hashRewardIdentifier(ip);
    for (let i = 0; i < 2; i++) {
      const existing = await createTestUser();
      await createGrantedSignupRewardEvent({ userId: existing.id, ipHash });
    }
    const testUser = await createTestUser({ balanceMicroUsd: 0 });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        "cf-connecting-ip": ip,
      },
    });

    expect(await getUserBalance(testUser.id)).toBe(0);
    const [updatedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.userId, testUser.id));
    expect(updatedEvent).toMatchObject({
      status: "blocked",
      reason: "ip_daily_limit",
      userId: testUser.id,
      ipHash,
    });
  });

  it("enforces rolling 24-hour IP cap across UTC midnight", async () => {
    registerSecurityPolicyProvider({
      signupRisk: { getSignupBonusLimits: () => RESTRICTED_SIGNUP_BONUS_LIMITS },
    });
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T00:15:00.000Z") });
    const ip = "203.0.113.21";
    const ipHash = hashRewardIdentifier(ip);
    const beforeMidnight = new Date("2026-12-22T23:30:00.000Z");
    for (let i = 0; i < 2; i++) {
      const existing = await createTestUser();
      await createGrantedSignupRewardEvent({
        userId: existing.id,
        ipHash,
        createdAt: beforeMidnight,
        qualifiedAt: beforeMidnight,
      });
    }
    const testUser = await createTestUser({ balanceMicroUsd: 0 });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: { "cf-connecting-ip": ip },
    });

    expect(await getUserBalance(testUser.id)).toBe(0);
    const [updatedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.userId, testUser.id));
    expect(updatedEvent).toMatchObject({
      status: "blocked",
      reason: "ip_daily_limit",
      userId: testUser.id,
      ipHash,
    });
  });

  it("serializes same-IP cap checks across concurrent signup bonus grants", async () => {
    registerSecurityPolicyProvider({
      signupRisk: { getSignupBonusLimits: () => RESTRICTED_SIGNUP_BONUS_LIMITS },
    });
    const ip = "203.0.113.22";
    const ipHash = hashRewardIdentifier(ip);
    const existing = await createTestUser();
    await createGrantedSignupRewardEvent({ userId: existing.id, ipHash });

    const firstUser = await createTestUser({
      email: "first-ip-cap@gmail.com",
      balanceMicroUsd: 0,
    });
    const secondUser = await createTestUser({
      email: "second-ip-cap@gmail.com",
      balanceMicroUsd: 0,
    });
    await createPendingSignupRewardEvent({ email: firstUser.email, ip });
    await createPendingSignupRewardEvent({ email: secondUser.email, ip });

    await Promise.all([
      createTestApp(firstUser.id, firstUser.email).request("/evaluate", {
        headers: { "cf-connecting-ip": ip },
      }),
      createTestApp(secondUser.id, secondUser.email).request("/evaluate", {
        headers: { "cf-connecting-ip": ip },
      }),
    ]);

    const balances = [await getUserBalance(firstUser.id), await getUserBalance(secondUser.id)].sort(
      (a, b) => (a ?? 0) - (b ?? 0),
    );
    expect(balances).toEqual([0, SIGNUP_BONUS_MICRO_USD]);

    const events = await db.select().from(rewardEvents).where(eq(rewardEvents.ipHash, ipHash));
    expect(events.filter((event) => event.status === "granted")).toHaveLength(2);
    const blockedEvent = events.find((event) => event.status === "blocked");
    expect(blockedEvent?.reason).toBe("ip_daily_limit");
  });

  it("counts granted signup bonuses by qualifiedAt instead of pending event creation time", async () => {
    registerSecurityPolicyProvider({
      signupRisk: { getSignupBonusLimits: () => RESTRICTED_SIGNUP_BONUS_LIMITS },
    });
    const ip = "203.0.113.25";
    const ipHash = hashRewardIdentifier(ip);
    const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const grantTime = new Date();
    for (let i = 0; i < 2; i++) {
      const existing = await createTestUser();
      await createGrantedSignupRewardEvent({
        userId: existing.id,
        ipHash,
        createdAt: twoDaysAgo,
        qualifiedAt: grantTime,
      });
    }
    const testUser = await createTestUser({ balanceMicroUsd: 0 });
    const event = await createPendingSignupRewardEvent({ email: testUser.email, ip });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=${event.id}`,
        "cf-connecting-ip": ip,
      },
    });

    expect(await getUserBalance(testUser.id)).toBe(0);
    const [updatedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.id, event.id));
    expect(updatedEvent).toMatchObject({
      status: "blocked",
      reason: "ip_daily_limit",
      userId: testUser.id,
      ipHash,
    });
  });

  it("blocks when same IP hash already has 5 granted signup bonuses in rolling 7 days", async () => {
    registerSecurityPolicyProvider({
      signupRisk: { getSignupBonusLimits: () => RESTRICTED_SIGNUP_BONUS_LIMITS },
    });
    const ip = "203.0.113.30";
    const ipHash = hashRewardIdentifier(ip);
    const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
    for (let i = 0; i < 5; i++) {
      const existing = await createTestUser();
      await createGrantedSignupRewardEvent({ userId: existing.id, ipHash, createdAt: twoDaysAgo });
    }
    const testUser = await createTestUser({ balanceMicroUsd: 0 });
    const event = await createPendingSignupRewardEvent({ email: testUser.email, ip });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=${event.id}`,
        "cf-connecting-ip": ip,
      },
    });

    expect(await getUserBalance(testUser.id)).toBe(0);
    const [updatedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.id, event.id));
    expect(updatedEvent).toMatchObject({
      status: "blocked",
      reason: "ip_weekly_limit",
      userId: testUser.id,
      ipHash,
    });
  });

  it("grants signup bonus when cookie is stale but email matches a pending event", async () => {
    const testUser = await createTestUser({ balanceMicroUsd: 0 });
    const event = await createPendingSignupRewardEvent({ email: testUser.email });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=00000000-0000-0000-0000-000000000000`,
        "cf-connecting-ip": "203.0.113.10",
      },
    });

    expect(await getUserBalance(testUser.id)).toBe(SIGNUP_BONUS_MICRO_USD);
    const records = await getSignupBonusRecords(testUser.id);
    expect(records.filter((record) => record.type === "signup_bonus")).toHaveLength(1);
    const [updatedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.id, event.id));
    expect(updatedEvent).toMatchObject({
      status: "granted",
      userId: testUser.id,
      amount: 0,
      metadata: { amountMicroUsd: SIGNUP_BONUS_MICRO_USD },
      ipHash: hashRewardIdentifier("203.0.113.10"),
    });
  });

  it("grants email fallback signup bonus once under concurrent evaluation", async () => {
    const testUser = await createTestUser({ balanceMicroUsd: 0 });
    const event = await createPendingSignupRewardEvent({ email: testUser.email });
    const app = createTestApp(testUser.id, testUser.email);

    await Promise.all([
      app.request("/evaluate", {
        headers: { "cf-connecting-ip": "203.0.113.10" },
      }),
      app.request("/evaluate", {
        headers: { "cf-connecting-ip": "203.0.113.10" },
      }),
    ]);

    expect(await getUserBalance(testUser.id)).toBe(SIGNUP_BONUS_MICRO_USD);
    const records = await getSignupBonusRecords(testUser.id);
    expect(records.filter((record) => record.type === "signup_bonus")).toHaveLength(1);
    const [updatedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.id, event.id));
    expect(updatedEvent).toMatchObject({
      status: "granted",
      userId: testUser.id,
      amount: 0,
      metadata: { amountMicroUsd: SIGNUP_BONUS_MICRO_USD },
    });
  });

  it("blocks a second claimed email fallback event when signup bonus was already granted", async () => {
    const testUser = await createTestUser({ balanceMicroUsd: 0 });
    const firstEvent = await createPendingSignupRewardEvent({ email: testUser.email });
    const secondEvent = await createPendingSignupRewardEvent({ email: testUser.email });
    const app = createTestApp(testUser.id, testUser.email);

    await Promise.all([
      app.request("/evaluate", {
        headers: { "cf-connecting-ip": "203.0.113.10" },
      }),
      app.request("/evaluate", {
        headers: { "cf-connecting-ip": "203.0.113.10" },
      }),
    ]);

    expect(await getUserBalance(testUser.id)).toBe(SIGNUP_BONUS_MICRO_USD);
    const records = await getSignupBonusRecords(testUser.id);
    const signupBonusRecords = records.filter((record) => record.type === "signup_bonus");
    expect(signupBonusRecords).toHaveLength(1);
    expect(signupBonusRecords[0]?.amountMicroUsd).toBe(SIGNUP_BONUS_MICRO_USD);

    const events = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.emailHash, hashRewardIdentifier(testUser.email)));
    const statuses = new Map(events.map((event) => [event.id, event.status]));
    expect([statuses.get(firstEvent.id), statuses.get(secondEvent.id)].sort()).toEqual([
      "blocked",
      "granted",
    ]);
    const blockedEvent = events.find((event) => event.status === "blocked");
    expect(blockedEvent?.reason).toBe("signup_bonus_already_evaluated");
  });

  it("creates its own reward when an unrelated pending event exists", async () => {
    const testUser = await createTestUser({ balanceMicroUsd: 0 });
    const event = await createPendingSignupRewardEvent({ email: "other@example.com" });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        "cf-connecting-ip": "203.0.113.10",
      },
    });

    expect(await getUserBalance(testUser.id)).toBe(SIGNUP_BONUS_MICRO_USD);
    const [updatedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.id, event.id));
    expect(updatedEvent).toMatchObject({
      status: "pending",
      userId: null,
    });
  });

  it("is idempotent when user already has a signup bonus credit record", async () => {
    const testUser = await createTestUser({ balanceMicroUsd: 0 });
    await addBalance({
      userId: testUser.id,
      amountMicroUsd: SIGNUP_BONUS_MICRO_USD,
      type: "signup_bonus",
    });
    const event = await createPendingSignupRewardEvent({ email: testUser.email });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=${event.id}`,
        "cf-connecting-ip": "203.0.113.10",
      },
    });

    expect(await getUserBalance(testUser.id)).toBe(SIGNUP_BONUS_MICRO_USD);
    const records = await getSignupBonusRecords(testUser.id);
    expect(records.filter((record) => record.type === "signup_bonus")).toHaveLength(1);
    const [updatedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.id, event.id));
    expect(updatedEvent).toMatchObject({
      status: "blocked",
      reason: "signup_bonus_already_evaluated",
      userId: testUser.id,
    });
  });

  it("is idempotent when user already has an evaluated signup bonus reward event", async () => {
    const testUser = await createTestUser({ balanceMicroUsd: 0 });
    const event = await createPendingSignupRewardEvent({ email: testUser.email });
    await db.insert(rewardEvents).values({
      type: "signup_bonus",
      status: "blocked",
      amount: 0,
      userId: testUser.id,
      reason: "ip_daily_limit",
      ipHash: hashRewardIdentifier("203.0.113.10"),
    });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=${event.id}`,
        "cf-connecting-ip": "203.0.113.10",
      },
    });

    expect(await getUserBalance(testUser.id)).toBe(0);
    const records = await getSignupBonusRecords(testUser.id);
    expect(records).toHaveLength(0);
    const [updatedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.id, event.id));
    expect(updatedEvent).toMatchObject({
      status: "blocked",
      reason: "signup_bonus_already_evaluated",
      userId: testUser.id,
    });
  });

  it("blocks a second account sharing the same signed device cookie even with a new email and IP", async () => {
    const firstUser = await createTestUser({ email: "device-one@gmail.com", balanceMicroUsd: 0 });
    const secondUser = await createTestUser({ email: "device-two@gmail.com", balanceMicroUsd: 0 });

    const firstRes = await createTestApp(firstUser.id, firstUser.email).request("/evaluate", {
      headers: {
        "cf-connecting-ip": "198.51.100.1",
        "cf-ipcountry": "GB",
        "cf-asn": "64514",
      },
    });
    const setCookie = firstRes.headers.get("set-cookie") ?? "";
    const deviceCookieMatch = setCookie.match(new RegExp(`${DEVICE_ID_COOKIE}=([^;]+)`));
    expect(deviceCookieMatch).not.toBeNull();
    const deviceCookie = `${DEVICE_ID_COOKIE}=${deviceCookieMatch![1]}`;

    expect(await getUserBalance(firstUser.id)).toBe(SIGNUP_BONUS_MICRO_USD);
    const [firstEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.userId, firstUser.id));
    expect(firstEvent?.status).toBe("granted");
    expect(firstEvent?.deviceHash).toMatch(/^[a-f0-9]{64}$/);
    expect(firstEvent?.metadata).toMatchObject({
      amountMicroUsd: SIGNUP_BONUS_MICRO_USD,
      network: { country: "GB", asn: 64514 },
    });

    await createTestApp(secondUser.id, secondUser.email).request("/evaluate", {
      headers: {
        cookie: deviceCookie,
        "cf-connecting-ip": "203.0.113.99",
        "cf-ipcountry": "ES",
        "cf-asn": "64515",
      },
    });

    expect(await getUserBalance(secondUser.id)).toBe(0);
    expect(await getSignupBonusRecords(secondUser.id)).toHaveLength(0);
    const [secondEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.userId, secondUser.id));
    expect(secondEvent).toMatchObject({
      status: "blocked",
      reason: "device_already_rewarded",
      deviceHash: firstEvent?.deviceHash,
    });
  });

  it("grants Email OTP accounts the signup bonus by default when OAuth is not required", async () => {
    const emailOtpUser = await createBaseTestUser({
      email: "otp-default@gmail.com",
      balanceMicroUsd: 0,
      signupAttribution: {
        version: 1,
        firstTouch: null,
        capturedAt: null,
        method: "email_otp",
      },
    });
    await createTestApp(emailOtpUser.id, emailOtpUser.email).request("/evaluate", {
      headers: { "cf-connecting-ip": "198.51.100.50" },
    });

    expect(await getUserBalance(emailOtpUser.id)).toBe(SIGNUP_BONUS_MICRO_USD);
  });

  it("blocks Email OTP and non-OAuth accounts when a policy provider requires OAuth", async () => {
    registerSecurityPolicyProvider({
      signupRisk: { getSignupBonusLimits: () => RESTRICTED_SIGNUP_BONUS_LIMITS },
    });
    const emailOtpUser = await createBaseTestUser({
      email: "otp-only@gmail.com",
      balanceMicroUsd: 0,
      signupAttribution: {
        version: 1,
        firstTouch: null,
        capturedAt: null,
        method: "email_otp",
      },
    });
    await createTestApp(emailOtpUser.id, emailOtpUser.email).request("/evaluate", {
      headers: { "cf-connecting-ip": "198.51.100.51" },
    });

    expect(await getUserBalance(emailOtpUser.id)).toBe(0);
    expect(await getSignupBonusRecords(emailOtpUser.id)).toHaveLength(0);
    const [otpEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.userId, emailOtpUser.id));
    expect(otpEvent).toMatchObject({
      status: "blocked",
      reason: "oauth_required_for_signup_bonus",
    });

    const unattributedUser = await createBaseTestUser({
      email: "no-oauth-account@gmail.com",
      balanceMicroUsd: 0,
      signupAttribution: null,
    });
    await createTestApp(unattributedUser.id, unattributedUser.email).request("/evaluate", {
      headers: { "cf-connecting-ip": "198.51.100.52" },
    });
    expect(await getUserBalance(unattributedUser.id)).toBe(0);
    const [unattributedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.userId, unattributedUser.id));
    expect(unattributedEvent).toMatchObject({
      status: "blocked",
      reason: "oauth_required_for_signup_bonus",
    });
  });

  it("blocks hosting/VPN ASNs and Tor exit nodes from receiving the signup bonus", async () => {
    registerSecurityPolicyProvider({
      signupRisk: {
        extractNetworkSignals: (headers) => {
          const country = headers.get("cf-ipcountry")?.trim().toUpperCase() ?? null;
          const asnRaw = headers.get("cf-asn")?.trim();
          const asn = asnRaw ? Number.parseInt(asnRaw, 10) : null;
          return {
            country,
            asn,
            isTor: country === "T1",
            hostingOrVpnAsn: asn === 64512 ? true : asn === null ? null : false,
          };
        },
      },
    });
    try {
      const vpnUser = await createTestUser({ email: "vpn-signup@gmail.com", balanceMicroUsd: 0 });
      await createTestApp(vpnUser.id, vpnUser.email).request("/evaluate", {
        headers: {
          "cf-connecting-ip": "198.51.100.60",
          "cf-ipcountry": "FR",
          "cf-asn": "64512",
        },
      });
      expect(await getUserBalance(vpnUser.id)).toBe(0);
      const [vpnEvent] = await db
        .select()
        .from(rewardEvents)
        .where(eq(rewardEvents.userId, vpnUser.id));
      expect(vpnEvent).toMatchObject({
        status: "blocked",
        reason: "hosting_or_vpn_asn",
        metadata: { network: { country: "FR", asn: 64512, hostingOrVpnAsn: true } },
      });

      const preparedVpnUser = await createTestUser({
        email: "prepared-vpn-signup@gmail.com",
        balanceMicroUsd: 0,
      });
      const [preparedEvent] = await db
        .insert(rewardEvents)
        .values({
          type: "signup_bonus",
          status: "pending",
          amount: 0,
          emailHash: hashRewardIdentifier(canonicalizeEmailForReward(preparedVpnUser.email)),
          ipHash: hashRewardIdentifier("198.51.100.72"),
          metadata: { network: { country: "FR", asn: 64513, hostingOrVpnAsn: true } },
        })
        .returning();
      await createTestApp(preparedVpnUser.id, preparedVpnUser.email).request("/evaluate", {
        headers: {
          cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=${preparedEvent!.id}`,
          "cf-connecting-ip": "203.0.113.87",
          "cf-ipcountry": "ES",
          "cf-asn": "64515",
        },
      });
      expect(await getUserBalance(preparedVpnUser.id)).toBe(0);
      const [blockedPrepared] = await db
        .select()
        .from(rewardEvents)
        .where(eq(rewardEvents.id, preparedEvent!.id));
      expect(blockedPrepared).toMatchObject({ status: "blocked", reason: "hosting_or_vpn_asn" });

      const torUser = await createTestUser({ email: "tor-signup@gmail.com", balanceMicroUsd: 0 });
      await createTestApp(torUser.id, torUser.email).request("/evaluate", {
        headers: {
          "cf-connecting-ip": "198.51.100.99",
          "cf-ipcountry": "T1",
        },
      });
      expect(await getUserBalance(torUser.id)).toBe(0);
      const [torEvent] = await db
        .select()
        .from(rewardEvents)
        .where(eq(rewardEvents.userId, torUser.id));
      expect(torEvent).toMatchObject({ status: "blocked", reason: "tor_exit_node" });
    } finally {
      resetSecurityPolicyProvider();
    }
  });

  it("serializes same-device signup bonus grants across concurrent requests for distinct accounts", async () => {
    const seedUser = await createTestUser({ email: "device-seed@gmail.com", balanceMicroUsd: 0 });
    const seedRes = await createTestApp(seedUser.id, seedUser.email).request("/evaluate");
    const seedCookie = (seedRes.headers.get("set-cookie") ?? "").match(
      new RegExp(`${DEVICE_ID_COOKIE}=([^;]+)`),
    );
    expect(seedCookie).not.toBeNull();

    await db.delete(rewardEvents).where(eq(rewardEvents.userId, seedUser.id));
    const deviceCookie = `${DEVICE_ID_COOKIE}=${seedCookie![1]}`;

    const userA = await createTestUser({ email: "device-race-a@gmail.com", balanceMicroUsd: 0 });
    const userB = await createTestUser({ email: "device-race-b@gmail.com", balanceMicroUsd: 0 });
    await Promise.all([
      createTestApp(userA.id, userA.email).request("/evaluate", {
        headers: { cookie: deviceCookie, "cf-connecting-ip": "198.51.100.11" },
      }),
      createTestApp(userB.id, userB.email).request("/evaluate", {
        headers: { cookie: deviceCookie, "cf-connecting-ip": "198.51.100.12" },
      }),
    ]);

    const balances = [await getUserBalance(userA.id), await getUserBalance(userB.id)].sort(
      (a, b) => (a ?? 0) - (b ?? 0),
    );
    expect(balances).toEqual([0, SIGNUP_BONUS_MICRO_USD]);
  });

  it("preserves existing pending Turnstile metadata when merging grant and network telemetry", async () => {
    const testUser = await createTestUser({ email: "preserve-meta@gmail.com", balanceMicroUsd: 0 });
    const [pending] = await db
      .insert(rewardEvents)
      .values({
        type: "signup_bonus",
        status: "pending",
        amount: 0,
        emailHash: hashRewardIdentifier(canonicalizeEmailForReward(testUser.email)),
        ipHash: hashRewardIdentifier("198.51.100.77"),
        metadata: { turnstile: { enabled: true, success: true } },
      })
      .returning();

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=${pending!.id}`,
        "cf-connecting-ip": "198.51.100.77",
        "cf-ipcountry": "JP",
        "cf-asn": "64516",
      },
    });

    const [granted] = await db.select().from(rewardEvents).where(eq(rewardEvents.id, pending!.id));
    expect(granted?.status).toBe("granted");
    expect(granted?.metadata).toMatchObject({
      turnstile: { enabled: true, success: true },
      amountMicroUsd: SIGNUP_BONUS_MICRO_USD,
      network: { country: "JP", asn: 64516 },
    });
  });
});
