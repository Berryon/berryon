import { SIGNUP_BONUS_CREDITS } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { rewardEvents, user } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import { addPermanentCredits } from "../credits-service";
import { canonicalizeEmailForReward } from "../email-risk";
import { hashRewardIdentifier, SIGNUP_REWARD_EVENT_COOKIE } from "../reward-event-service";
import { ensureSignupBonusEvaluated } from "../signup-bonus-service";

function createTestApp(userId: string) {
  return new Hono().get("/evaluate", async (c) => {
    await ensureSignupBonusEvaluated(c, userId);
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

async function evaluate(userId: string, eventId: string, ip: string) {
  await createTestApp(userId).request("/evaluate", {
    headers: {
      cookie: `${SIGNUP_REWARD_EVENT_COOKIE}=${eventId}`,
      "cf-connecting-ip": ip,
    },
  });
}

async function getCredits(userId: string) {
  const [row] = await db.select({ credits: user.credits }).from(user).where(eq(user.id, userId));
  return row?.credits;
}

describe("signup bonus email risk", () => {
  it("blocks a second reward claimed through a Gmail alias", async () => {
    const first = await createTestUser({
      emailVerified: true,
      email: "john.smith+first@gmail.com",
      dailyBalance: 0,
      permanentBalance: 0,
    });
    const firstEvent = await createPendingEvent(first.email, "203.0.113.41");
    await evaluate(first.id, firstEvent.id, "203.0.113.41");

    const alias = await createTestUser({
      emailVerified: true,
      email: "j.o.h.n.s.m.i.t.h+second@googlemail.com",
      dailyBalance: 0,
      permanentBalance: 0,
    });
    const aliasEvent = await createPendingEvent(alias.email, "203.0.113.42");
    await evaluate(alias.id, aliasEvent.id, "203.0.113.42");

    expect(await getCredits(first.id)).toBe(SIGNUP_BONUS_CREDITS);
    expect(await getCredits(alias.id)).toBe(0);
    const [event] = await db.select().from(rewardEvents).where(eq(rewardEvents.id, aliasEvent.id));
    expect(event).toMatchObject({
      status: "blocked",
      reason: "canonical_email_already_rewarded",
    });
  });

  it("blocks a prepared event carrying an email eligibility reason", async () => {
    const testUser = await createTestUser({
      emailVerified: true,
      email: "creator@unknown-company.example",
      dailyBalance: 0,
      permanentBalance: 0,
    });
    const event = await createPendingEvent(testUser.email, "203.0.113.43");
    await db
      .update(rewardEvents)
      .set({ reason: "untrusted_email_domain" })
      .where(eq(rewardEvents.id, event.id));

    await evaluate(testUser.id, event.id, "203.0.113.43");

    expect(await getCredits(testUser.id)).toBe(0);
    const [updated] = await db.select().from(rewardEvents).where(eq(rewardEvents.id, event.id));
    expect(updated).toMatchObject({ status: "blocked", reason: "untrusted_email_domain" });
  });

  it("rechecks email eligibility when an OAuth preparation has no email hash", async () => {
    const testUser = await createTestUser({
      emailVerified: true,
      email: "creator@unknown-company.example",
      dailyBalance: 0,
      permanentBalance: 0,
    });
    const event = await createPendingEvent(undefined, "203.0.113.44");

    await evaluate(testUser.id, event.id, "203.0.113.44");

    expect(await getCredits(testUser.id)).toBe(0);
    const [updated] = await db.select().from(rewardEvents).where(eq(rewardEvents.id, event.id));
    expect(updated).toMatchObject({
      status: "blocked",
      reason: "untrusted_email_domain",
      userId: testUser.id,
    });
  });

  it("blocks a Gmail alias of a historical signup credit without a reward event", async () => {
    const historical = await createTestUser({
      emailVerified: true,
      email: "legacy.user+old@gmail.com",
      dailyBalance: 0,
      permanentBalance: 0,
    });
    await addPermanentCredits(historical.id, SIGNUP_BONUS_CREDITS, "signup_bonus");

    const alias = await createTestUser({
      emailVerified: true,
      email: "l.e.g.a.c.y.u.s.e.r+new@googlemail.com",
      dailyBalance: 0,
      permanentBalance: 0,
    });
    const event = await createPendingEvent(alias.email, "203.0.113.45");
    await evaluate(alias.id, event.id, "203.0.113.45");

    expect(await getCredits(alias.id)).toBe(0);
    const [updated] = await db.select().from(rewardEvents).where(eq(rewardEvents.id, event.id));
    expect(updated).toMatchObject({
      status: "blocked",
      reason: "canonical_email_already_rewarded",
    });
  });
});
