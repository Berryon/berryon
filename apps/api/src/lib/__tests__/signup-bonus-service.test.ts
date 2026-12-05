import { SIGNUP_BONUS_CREDITS } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { account, creditRecords, rewardEvents, user } from "../../db/schema";
import { createTestUser as createBaseTestUser } from "../../test/setup";
import { addPermanentCredits, ensureDailyGranted } from "../credits-service";
import { canonicalizeEmailForReward } from "../email-risk";
import { hashRewardIdentifier, SIGNUP_REWARD_EVENT_COOKIE } from "../reward-event-service";
import { ensureSignupBonusEvaluated } from "../signup-bonus-service";

function createTestUser(overrides?: Parameters<typeof createBaseTestUser>[0]) {
  return createBaseTestUser({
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
    amount: SIGNUP_BONUS_CREDITS,
    userId: input.userId,
    ipHash: input.ipHash,
    qualifiedAt,
    createdAt,
    updatedAt: qualifiedAt,
  });
}

async function getUserCredits(userId: string) {
  const [row] = await db.select().from(user).where(eq(user.id, userId));
  return row?.credits;
}

async function getUserBalances(userId: string) {
  const [row] = await db.select().from(user).where(eq(user.id, userId));
  return {
    credits: row?.credits,
    permanentBalance: row?.permanentBalance,
  };
}

async function getSignupBonusRecords(userId: string) {
  return db.select().from(creditRecords).where(eq(creditRecords.userId, userId));
}

describe("ensureSignupBonusEvaluated", () => {
  it("grants a Google signup once across parallel requests and a later login without prepare", async () => {
    const testUser = await createTestUser({
      email: "new-direct@gmail.com",
      dailyBalance: 0,
      permanentBalance: 0,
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
    expect(await getUserBalances(testUser.id)).toEqual({
      credits: SIGNUP_BONUS_CREDITS,
      permanentBalance: SIGNUP_BONUS_CREDITS,
    });
    expect(await getSignupBonusRecords(testUser.id)).toHaveLength(1);
    const [event] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.userId, testUser.id));
    expect(event).toMatchObject({ status: "granted", reason: null });
    await app.request("/evaluate", { headers: { "cf-connecting-ip": "203.0.113.91" } });
    await db.transaction((tx) => ensureDailyGranted(tx, testUser.id));
    expect(await getUserCredits(testUser.id)).toBe(SIGNUP_BONUS_CREDITS);
    expect(await getSignupBonusRecords(testUser.id)).toHaveLength(1);
  });

  it("does not backfill historical accounts or previously blocked signup rewards", async () => {
    const old = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
    await db
      .update(user)
      .set({ createdAt: new Date(Date.now() - 86400000) })
      .where(eq(user.id, old.id));
    const blocked = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
    await db.insert(rewardEvents).values({
      userId: blocked.id,
      type: "signup_bonus",
      status: "blocked",
      reason: "missing_signup_verification",
    });
    for (const account of [old, blocked]) {
      await createTestApp(account.id, account.email).request("/evaluate");
      expect(await getUserCredits(account.id)).toBe(0);
      expect(await getSignupBonusRecords(account.id)).toHaveLength(0);
    }
  });

  it("grants signup bonus immediately when a valid pending reward event exists", async () => {
    const testUser = await createTestUser({
      email: "creator@gmail.com",
      dailyBalance: 0,
      permanentBalance: 0,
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
    expect(await getUserCredits(testUser.id)).toBe(SIGNUP_BONUS_CREDITS);

    const records = await getSignupBonusRecords(testUser.id);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      type: "signup_bonus",
      amount: SIGNUP_BONUS_CREDITS,
      balanceBefore: 0,
      balanceAfter: SIGNUP_BONUS_CREDITS,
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
      amount: SIGNUP_BONUS_CREDITS,
      ipHash: hashRewardIdentifier("203.0.113.10"),
    });
    expect(res.headers.get("set-cookie")).toContain(`${SIGNUP_REWARD_EVENT_COOKIE}=`);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("blocks when same IP hash already has 3 granted signup bonuses in current UTC day without prepare", async () => {
    const ip = "203.0.113.20";
    const ipHash = hashRewardIdentifier(ip);
    for (let i = 0; i < 3; i++) {
      const existing = await createTestUser();
      await createGrantedSignupRewardEvent({ userId: existing.id, ipHash });
    }
    const testUser = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        "cf-connecting-ip": ip,
      },
    });

    expect(await getUserCredits(testUser.id)).toBe(0);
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
    const ip = "203.0.113.22";
    const ipHash = hashRewardIdentifier(ip);
    for (let i = 0; i < 2; i++) {
      const existing = await createTestUser();
      await createGrantedSignupRewardEvent({ userId: existing.id, ipHash });
    }

    const firstUser = await createTestUser({
      email: "first-ip-cap@gmail.com",
      dailyBalance: 0,
      permanentBalance: 0,
    });
    const secondUser = await createTestUser({
      email: "second-ip-cap@gmail.com",
      dailyBalance: 0,
      permanentBalance: 0,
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

    const balances = [
      await getUserBalances(firstUser.id),
      await getUserBalances(secondUser.id),
    ].sort((a, b) => (a.credits ?? 0) - (b.credits ?? 0));
    expect(balances).toEqual([
      { credits: 0, permanentBalance: 0 },
      { credits: SIGNUP_BONUS_CREDITS, permanentBalance: SIGNUP_BONUS_CREDITS },
    ]);

    const events = await db.select().from(rewardEvents).where(eq(rewardEvents.ipHash, ipHash));
    expect(events.filter((event) => event.status === "granted")).toHaveLength(3);
    const blockedEvent = events.find((event) => event.status === "blocked");
    expect(blockedEvent?.reason).toBe("ip_daily_limit");
  });

  it("counts granted signup bonuses by qualifiedAt instead of pending event creation time", async () => {
    const ip = "203.0.113.25";
    const ipHash = hashRewardIdentifier(ip);
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const grantTime = new Date();
    for (let i = 0; i < 3; i++) {
      const existing = await createTestUser();
      await createGrantedSignupRewardEvent({
        userId: existing.id,
        ipHash,
        createdAt: yesterday,
        qualifiedAt: grantTime,
      });
    }
    const testUser = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
    const event = await createPendingSignupRewardEvent({ email: testUser.email, ip });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=${event.id}`,
        "cf-connecting-ip": ip,
      },
    });

    expect(await getUserCredits(testUser.id)).toBe(0);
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

  it("blocks when same IP hash already has 10 granted signup bonuses in rolling 7 days", async () => {
    const ip = "203.0.113.30";
    const ipHash = hashRewardIdentifier(ip);
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    for (let i = 0; i < 10; i++) {
      const existing = await createTestUser();
      await createGrantedSignupRewardEvent({ userId: existing.id, ipHash, createdAt: yesterday });
    }
    const testUser = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
    const event = await createPendingSignupRewardEvent({ email: testUser.email, ip });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=${event.id}`,
        "cf-connecting-ip": ip,
      },
    });

    expect(await getUserCredits(testUser.id)).toBe(0);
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
    const testUser = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
    const event = await createPendingSignupRewardEvent({ email: testUser.email });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=00000000-0000-0000-0000-000000000000`,
        "cf-connecting-ip": "203.0.113.10",
      },
    });

    expect(await getUserCredits(testUser.id)).toBe(SIGNUP_BONUS_CREDITS);
    const records = await getSignupBonusRecords(testUser.id);
    expect(records.filter((record) => record.type === "signup_bonus")).toHaveLength(1);
    const [updatedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.id, event.id));
    expect(updatedEvent).toMatchObject({
      status: "granted",
      userId: testUser.id,
      amount: SIGNUP_BONUS_CREDITS,
      ipHash: hashRewardIdentifier("203.0.113.10"),
    });
  });

  it("grants email fallback signup bonus once under concurrent evaluation", async () => {
    const testUser = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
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

    expect(await getUserCredits(testUser.id)).toBe(SIGNUP_BONUS_CREDITS);
    const records = await getSignupBonusRecords(testUser.id);
    expect(records.filter((record) => record.type === "signup_bonus")).toHaveLength(1);
    const [updatedEvent] = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.id, event.id));
    expect(updatedEvent).toMatchObject({
      status: "granted",
      userId: testUser.id,
      amount: SIGNUP_BONUS_CREDITS,
    });
  });

  it("blocks a second claimed email fallback event when signup bonus was already granted", async () => {
    const testUser = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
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

    expect(await getUserBalances(testUser.id)).toEqual({
      credits: SIGNUP_BONUS_CREDITS,
      permanentBalance: SIGNUP_BONUS_CREDITS,
    });
    const records = await getSignupBonusRecords(testUser.id);
    const signupBonusRecords = records.filter((record) => record.type === "signup_bonus");
    expect(signupBonusRecords).toHaveLength(1);
    expect(signupBonusRecords[0]?.amount).toBe(SIGNUP_BONUS_CREDITS);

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
    const testUser = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
    const event = await createPendingSignupRewardEvent({ email: "other@example.com" });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        "cf-connecting-ip": "203.0.113.10",
      },
    });

    expect(await getUserCredits(testUser.id)).toBe(SIGNUP_BONUS_CREDITS);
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
    const testUser = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
    await addPermanentCredits(testUser.id, SIGNUP_BONUS_CREDITS, "signup_bonus");
    const event = await createPendingSignupRewardEvent({ email: testUser.email });

    await createTestApp(testUser.id, testUser.email).request("/evaluate", {
      headers: {
        cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=${event.id}`,
        "cf-connecting-ip": "203.0.113.10",
      },
    });

    expect(await getUserCredits(testUser.id)).toBe(SIGNUP_BONUS_CREDITS);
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
    const testUser = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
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

    expect(await getUserCredits(testUser.id)).toBe(0);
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
});
