import { SIGNUP_BONUS_MICRO_USD } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db";
import { creditRecords, rewardEvents, user } from "../../db/schema";
import { createTestUser as createBaseTestUser } from "../../test/setup";
import { canonicalizeEmailForReward } from "../email-risk";
import { hashRewardIdentifier, SIGNUP_REWARD_EVENT_COOKIE } from "../reward-event-service";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "../security-policy-registry";
import { ensureSignupBonusEvaluated } from "../signup-bonus-service";

function createTestUser(overrides?: Parameters<typeof createBaseTestUser>[0]) {
  return createBaseTestUser({
    signupAttribution: {
      version: 1,
      firstTouch: null,
      capturedAt: null,
      method: "google_oauth",
    },
    ...overrides,
  });
}

function createTestApp(userId: string, email: string) {
  return new Hono().get("/evaluate", async (c) => {
    await ensureSignupBonusEvaluated(c, userId, email);
    return c.json({ ok: true });
  });
}

async function createPendingEvent(email: string | undefined, ip: string) {
  const [event] = await db
    .insert(rewardEvents)
    .values({
      type: "signup_bonus",
      status: "pending",
      emailHash: email ? hashRewardIdentifier(canonicalizeEmailForReward(email)) : null,
      ipHash: hashRewardIdentifier(ip),
    })
    .returning();
  if (!event) throw new Error("Failed to create test reward event");
  return event;
}

async function evaluate(userId: string, email: string, eventId: string, ip: string) {
  await createTestApp(userId, email).request("/evaluate", {
    headers: {
      cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=${eventId}`,
      "cf-connecting-ip": ip,
    },
  });
}

async function getBalance(userId: string) {
  const [row] = await db
    .select({ balanceMicroUsd: user.balanceMicroUsd })
    .from(user)
    .where(eq(user.id, userId));
  return row?.balanceMicroUsd;
}

describe("signup bonus email risk", () => {
  beforeEach(() => {
    registerSecurityPolicyProvider({
      signupRisk: {
        getRegistrationEmailBlockReason: (email) =>
          email.toLowerCase().endsWith("@gmail.com") ||
          email.toLowerCase().endsWith("@googlemail.com")
            ? null
            : "untrusted_email_domain",
        canonicalizeEmailForReward: (email) => {
          const [rawLocal = "", rawDomain = ""] = email.trim().toLowerCase().split("@");
          if (rawDomain === "gmail.com" || rawDomain === "googlemail.com") {
            return `${rawLocal.split("+")[0].replace(/\./g, "")}@gmail.com`;
          }
          return `${rawLocal}@${rawDomain}`;
        },
      },
    });
  });

  afterEach(() => {
    resetSecurityPolicyProvider();
  });

  it("blocks a second reward claimed through a Gmail alias", async () => {
    const first = await createTestUser({
      email: "john.smith+first@gmail.com",
      balanceMicroUsd: 0,
    });
    const firstEvent = await createPendingEvent(first.email, "203.0.113.41");
    await evaluate(first.id, first.email, firstEvent.id, "203.0.113.41");

    const alias = await createTestUser({
      email: "j.o.h.n.s.m.i.t.h+second@googlemail.com",
      balanceMicroUsd: 0,
    });
    const aliasEvent = await createPendingEvent(alias.email, "203.0.113.42");
    await evaluate(alias.id, alias.email, aliasEvent.id, "203.0.113.42");

    expect(await getBalance(first.id)).toBe(SIGNUP_BONUS_MICRO_USD);
    expect(await getBalance(alias.id)).toBe(0);
    const [event] = await db.select().from(rewardEvents).where(eq(rewardEvents.id, aliasEvent.id));
    expect(event).toMatchObject({
      status: "blocked",
      reason: "canonical_email_already_rewarded",
    });
  });

  it("blocks a prepared event carrying an email eligibility reason", async () => {
    const testUser = await createTestUser({
      email: "creator@unknown-company.example",
      balanceMicroUsd: 0,
    });
    const event = await createPendingEvent(testUser.email, "203.0.113.43");
    await db
      .update(rewardEvents)
      .set({ reason: "untrusted_email_domain" })
      .where(eq(rewardEvents.id, event.id));

    await evaluate(testUser.id, testUser.email, event.id, "203.0.113.43");

    expect(await getBalance(testUser.id)).toBe(0);
    const [updated] = await db.select().from(rewardEvents).where(eq(rewardEvents.id, event.id));
    expect(updated).toMatchObject({ status: "blocked", reason: "untrusted_email_domain" });
  });

  it("rechecks email eligibility when an OAuth preparation has no email hash", async () => {
    const testUser = await createTestUser({
      email: "creator@unknown-company.example",
      balanceMicroUsd: 0,
    });
    const event = await createPendingEvent(undefined, "203.0.113.44");

    await evaluate(testUser.id, testUser.email, event.id, "203.0.113.44");

    expect(await getBalance(testUser.id)).toBe(0);
    const [updated] = await db.select().from(rewardEvents).where(eq(rewardEvents.id, event.id));
    expect(updated).toMatchObject({
      status: "blocked",
      reason: "untrusted_email_domain",
      userId: testUser.id,
    });
  });

  it("blocks a Gmail alias of a historical signup credit without a reward event", async () => {
    const historical = await createTestUser({
      email: "legacy.user+old@gmail.com",
      balanceMicroUsd: 0,
    });
    // A legacy credit-era signup bonus still blocks aliases.
    await db.insert(creditRecords).values({
      userId: historical.id,
      type: "signup_bonus",
      amount: 100,
      balanceBefore: 0,
      balanceAfter: 100,
    });

    const alias = await createTestUser({
      email: "l.e.g.a.c.y.u.s.e.r+new@googlemail.com",
      balanceMicroUsd: 0,
    });
    const event = await createPendingEvent(alias.email, "203.0.113.45");
    await evaluate(alias.id, alias.email, event.id, "203.0.113.45");

    expect(await getBalance(alias.id)).toBe(0);
    const [updated] = await db.select().from(rewardEvents).where(eq(rewardEvents.id, event.id));
    expect(updated).toMatchObject({
      status: "blocked",
      reason: "canonical_email_already_rewarded",
    });
  });
});
