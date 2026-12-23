import { SIGNUP_BONUS_MICRO_USD } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { balanceLedger, creditRecords, orders, rewardEvents } from "../db/schema";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "../lib/security-policy-registry";
import { createTestUser } from "../test/setup";
import userRoute from "./user";

afterEach(() => {
  resetSecurityPolicyProvider();
});

const mocks = vi.hoisted(() => ({ getSessionOrMock: vi.fn() }));
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: mocks.getSessionOrMock }));
const app = new Hono().route("/user", userRoute);

async function profile(account: Awaited<ReturnType<typeof createTestUser>>) {
  mocks.getSessionOrMock.mockResolvedValue({ user: { id: account.id, email: account.email } });
  const response = await app.request("/user/me");
  expect(response.status).toBe(200);
  return ((await response.json()) as { data: Record<string, unknown> }).data;
}

describe("profile balance policy", () => {
  it("grants an eligible OAuth account $0.30 once, with one ledger entry", async () => {
    const account = await createTestUser({
      email: "profile-new@gmail.com",
      balanceMicroUsd: 0,
      signupAttribution: {
        version: 1,
        firstTouch: null,
        capturedAt: null,
        method: "google_oauth",
      },
    });
    for (let read = 0; read < 2; read++) {
      expect(await profile(account)).toMatchObject({
        balanceMicroUsd: SIGNUP_BONUS_MICRO_USD,
        billingEnabled: true,
        hasPurchased: false,
        limits: { maxActiveGenerationTasks: 8, workspaceStorageLimitBytes: 20 * 1024 ** 3 },
      });
    }
    const entries = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, account.id));
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      type: "signup_bonus",
      amountMicroUsd: SIGNUP_BONUS_MICRO_USD,
      balanceBeforeMicroUsd: 0,
      balanceAfterMicroUsd: SIGNUP_BONUS_MICRO_USD,
    });
    expect(
      await db.select().from(creditRecords).where(eq(creditRecords.userId, account.id)),
    ).toEqual([]);
  });

  it("keeps Email OTP signups at $0 when a policy provider requires OAuth", async () => {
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
    const account = await createTestUser({
      email: "profile-otp@gmail.com",
      balanceMicroUsd: 0,
      signupAttribution: {
        version: 1,
        firstTouch: null,
        capturedAt: null,
        method: "email_otp",
      },
    });
    expect(await profile(account)).toMatchObject({
      balanceMicroUsd: 0,
      billingEnabled: true,
      hasPurchased: false,
    });
    expect(
      await db.select().from(balanceLedger).where(eq(balanceLedger.userId, account.id)),
    ).toHaveLength(0);
  });

  it("does not grant again when a legacy signup bonus was already given", async () => {
    const account = await createTestUser({ balanceMicroUsd: 2_000_000 });
    await db.insert(rewardEvents).values({
      userId: account.id,
      type: "signup_bonus",
      status: "granted",
      amount: 200,
    });
    for (let read = 0; read < 2; read++) {
      expect(await profile(account)).toMatchObject({ balanceMicroUsd: 2_000_000 });
    }
    expect(
      await db.select().from(balanceLedger).where(eq(balanceLedger.userId, account.id)),
    ).toEqual([]);
  });

  it("no longer exposes plans, credit pools or daily grants", async () => {
    const account = await createTestUser({
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionBillingInterval: "monthly",
      balanceMicroUsd: 15_000_000,
    });
    await db.insert(rewardEvents).values({
      userId: account.id,
      type: "signup_bonus",
      status: "granted",
      amount: 100,
    });
    const data = await profile(account);
    expect(data).toMatchObject({ balanceMicroUsd: 15_000_000 });
    for (const key of [
      "credits",
      "dailyBalance",
      "subscriptionBalance",
      "permanentBalance",
      "dailyGrantAmount",
      "plan",
      "entitlements",
    ]) {
      expect(data).not.toHaveProperty(key);
    }
  });

  it.each([
    { status: "completed", amount: 900, hasPurchased: true },
    { status: "pending", amount: 900, hasPurchased: false },
    { status: "failed", amount: 900, hasPurchased: false },
    { status: "completed", amount: 0, hasPurchased: false },
  ])("reports purchase history for $status payment of $amount", async (payment) => {
    const account = await createTestUser();
    await db.insert(orders).values({
      userId: account.id,
      packageId: "balance_topup",
      amount: payment.amount,
      balanceMicroUsdGranted: 10_000_000,
      status: payment.status,
      stripeSessionId: "cs_profile_test",
    });
    expect(await profile(account)).toMatchObject({
      hasPurchased: payment.hasPurchased,
    });
  });

  it("does not treat another user's purchase as this user's", async () => {
    const purchaser = await createTestUser();
    const account = await createTestUser();
    await db.insert(orders).values({
      userId: purchaser.id,
      packageId: "balance_topup",
      amount: 1095,
      balanceMicroUsdGranted: 10_000_000,
      status: "completed",
      stripeSessionId: "cs_other_user",
    });
    expect(await profile(account)).toMatchObject({ hasPurchased: false });
  });
});
