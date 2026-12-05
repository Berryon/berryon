import { SIGNUP_BONUS_CREDITS } from "@repo/shared";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { user } from "../db/schema";
import { ensureDailyGranted, ensureSubscriptionAllowance } from "../lib/credits-service";
import { createTestUser } from "../test/setup";
import { applyDevPlanState } from "./dev";

describe("dev plan state", () => {
  it.each(["full", "half", "empty"] as const)(
    "uses permanent signup credits for the free %s preset",
    async (balancePreset) => {
      const account = await createTestUser({ credits: 0, permanentBalance: 0 });
      const result = await applyDevPlanState(account.id, {
        tier: "free",
        scenario: "active",
        balancePreset,
        billingInterval: "monthly",
      });
      const balances = { full: SIGNUP_BONUS_CREDITS, half: SIGNUP_BONUS_CREDITS / 2, empty: 0 };
      expect(result).toMatchObject({
        dailyBalance: 0,
        subscriptionBalance: 0,
        permanentBalance: balances[balancePreset],
        credits: balances[balancePreset],
      });
    },
  );
  it("applies a full active paid plan state", async () => {
    const account = await createTestUser({ credits: 0, permanentBalance: 0 });

    const result = await applyDevPlanState(account.id, {
      tier: "pro",
      scenario: "active",
      balancePreset: "full",
      billingInterval: "annual",
    });

    expect(result).toMatchObject({
      tier: "pro",
      effectiveTier: "pro",
      subscriptionStatus: "active",
      billingInterval: "annual",
      cancelAtPeriodEnd: false,
      dailyBalance: 0,
      subscriptionBalance: 10000,
      permanentBalance: 0,
      credits: 10000,
    });
  });

  it("keeps entitlement during cancel-at-period-end simulation", async () => {
    const account = await createTestUser({ credits: 0, permanentBalance: 0 });

    const result = await applyDevPlanState(account.id, {
      tier: "studio",
      scenario: "canceling",
      balancePreset: "half",
      billingInterval: "monthly",
    });

    expect(result).toMatchObject({
      tier: "studio",
      effectiveTier: "studio",
      subscriptionStatus: "active",
      cancelAtPeriodEnd: true,
      dailyBalance: 0,
      subscriptionBalance: 12000,
      credits: 12000,
    });
  });

  it("keeps the plan label but removes entitlement for past due simulation", async () => {
    const account = await createTestUser({ credits: 0, permanentBalance: 0 });

    const result = await applyDevPlanState(account.id, {
      tier: "starter",
      scenario: "past_due",
      balancePreset: "full",
      billingInterval: "monthly",
    });

    expect(result).toMatchObject({
      tier: "starter",
      effectiveTier: "free",
      subscriptionStatus: "past_due",
      cancelAtPeriodEnd: false,
      dailyBalance: 0,
      subscriptionBalance: 0,
      permanentBalance: SIGNUP_BONUS_CREDITS,
      credits: SIGNUP_BONUS_CREDITS,
    });
  });

  it("clears subscription fields for free simulation", async () => {
    const account = await createTestUser({
      credits: 5000,
      dailyBalance: 50,
      subscriptionBalance: 4000,
      permanentBalance: 950,
      planTier: "pro",
      subscriptionStatus: "active",
    });

    const result = await applyDevPlanState(account.id, {
      tier: "free",
      scenario: "active",
      balancePreset: "empty",
      billingInterval: "annual",
    });

    expect(result).toMatchObject({
      tier: "free",
      effectiveTier: "free",
      subscriptionStatus: "inactive",
      billingInterval: null,
      dailyBalance: 0,
      subscriptionBalance: 0,
      permanentBalance: 0,
      credits: 0,
    });

    const [updated] = await getDb().select().from(user).where(eq(user.id, account.id));
    expect(updated.subscriptionCurrentPeriodStart).toBeNull();
    expect(updated.subscriptionCurrentPeriodEnd).toBeNull();
    expect(updated.stripeCustomerId).toBeNull();
    expect(updated.stripeSubscriptionId).toBeNull();
  });

  it("keeps an empty paid simulation from being auto-refreshed immediately", async () => {
    const account = await createTestUser({ credits: 0, permanentBalance: 0 });

    await applyDevPlanState(account.id, {
      tier: "pro",
      scenario: "active",
      balancePreset: "empty",
      billingInterval: "monthly",
    });

    await getDb().transaction(async (tx) => {
      await ensureDailyGranted(tx, account.id);
      await ensureSubscriptionAllowance(tx, account.id);
    });

    const [updated] = await getDb().select().from(user).where(eq(user.id, account.id));
    expect(updated.dailyBalance).toBe(0);
    expect(updated.subscriptionBalance).toBe(0);
    expect(updated.credits).toBe(0);
  });
});
