import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { creditRecords, orders, rewardEvents, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import userRoute from "./user";

const mocks = vi.hoisted(() => ({ getSessionOrMock: vi.fn() }));
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: mocks.getSessionOrMock }));
const app = new Hono().route("/user", userRoute);

async function profile(account: Awaited<ReturnType<typeof createTestUser>>) {
  mocks.getSessionOrMock.mockResolvedValue({ user: { id: account.id, email: account.email } });
  const response = await app.request("/user/me");
  expect(response.status).toBe(200);
  return ((await response.json()) as { data: Record<string, unknown> }).data;
}

describe("profile credit policy", () => {
  it("grants a new account 100 permanent credits once with no daily grant", async () => {
    const account = await createTestUser({
      email: "profile-new@gmail.com",
      emailVerified: true,
      permanentBalance: 0,
    });
    for (let read = 0; read < 2; read++) {
      expect(await profile(account)).toMatchObject({
        credits: 100,
        permanentBalance: 100,
        dailyBalance: 0,
        dailyGrantAmount: 0,
        hasPurchasedCredits: false,
      });
    }
    const records = await db
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, account.id));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ type: "signup_bonus", amount: 100 });
  });

  it("preserves an existing signup balance across repeated profile reads", async () => {
    const account = await createTestUser({ permanentBalance: 200 });
    await db.insert(rewardEvents).values({
      userId: account.id,
      type: "signup_bonus",
      status: "granted",
      amount: 200,
    });
    for (let read = 0; read < 2; read++) {
      expect(await profile(account)).toMatchObject({ credits: 200, permanentBalance: 200 });
    }
    const [updated] = await db.select().from(user).where(eq(user.id, account.id));
    expect(updated.dailyGrantedAt).toBeNull();
    expect(
      await db.select().from(creditRecords).where(eq(creditRecords.userId, account.id)),
    ).toEqual([]);
  });

  it("preserves paid subscription and purchased balances", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const account = await createTestUser({
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionBillingInterval: "monthly",
      subscriptionBalance: 1000,
      subscriptionGrantedAt: today,
      permanentBalance: 500,
    });
    await db
      .update(user)
      .set({
        subscriptionCurrentPeriodStart: new Date(`${today}T00:00:00Z`),
        subscriptionCurrentPeriodEnd: new Date(Date.now() + 30 * 86400000),
      })
      .where(eq(user.id, account.id));
    expect(await profile(account)).toMatchObject({
      credits: 1500,
      subscriptionBalance: 1000,
      permanentBalance: 500,
      dailyBalance: 0,
      dailyGrantAmount: 0,
    });
  });

  it.each([
    { status: "completed", amount: 900, hasPurchasedCredits: true },
    { status: "pending", amount: 900, hasPurchasedCredits: false },
    { status: "failed", amount: 900, hasPurchasedCredits: false },
    { status: "completed", amount: 0, hasPurchasedCredits: false },
  ])("reports credit purchase history for $status payment of $amount", async (payment) => {
    const account = await createTestUser();
    await db.insert(orders).values({
      userId: account.id,
      packageId: "basic",
      amount: payment.amount,
      credits: 1000,
      status: payment.status,
      stripeSessionId: "cs_profile_test",
    });
    expect(await profile(account)).toMatchObject({
      hasPurchasedCredits: payment.hasPurchasedCredits,
    });
  });

  it("does not treat another user's purchase or subscription as a credit-pack purchase", async () => {
    const purchaser = await createTestUser();
    const account = await createTestUser({
      planTier: "pro",
      subscriptionStatus: "active",
      stripeSubscriptionId: "sub_profile_test",
    });
    await db.insert(orders).values({
      userId: purchaser.id,
      packageId: "basic",
      amount: 900,
      credits: 1000,
      status: "completed",
      stripeSessionId: "cs_other_user",
    });
    expect(await profile(account)).toMatchObject({ hasPurchasedCredits: false });
    expect(
      await db
        .select()
        .from(creditRecords)
        .where(and(eq(creditRecords.userId, account.id), eq(creditRecords.type, "daily_grant"))),
    ).toEqual([]);
  });
});
