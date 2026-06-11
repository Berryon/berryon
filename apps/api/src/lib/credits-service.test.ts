import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../db";
import { creditRecords, user } from "../db/schema";
import { cleanupDatabase, createTestUser } from "../test/setup";

const { addPermanentCredits, ensureSubscriptionAllowance, spendCreditsDirect } = await import(
  "./credits-service"
);

async function fetchUser(id: string) {
  const [u] = await db.select().from(user).where(eq(user.id, id));
  return u;
}

function formatUtcDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

describe("credits-service", () => {
  beforeEach(async () => {
    await cleanupDatabase();
  });

  describe("addPermanentCredits", () => {
    it("adds to the permanent pool and writes audit record", async () => {
      const u = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
      const res = await addPermanentCredits(u.id, 100, "signup_bonus");

      expect(res.balanceBefore).toBe(0);
      expect(res.balanceAfter).toBe(100);

      const updated = await fetchUser(u.id);
      expect(updated.dailyBalance).toBe(0);
      expect(updated.permanentBalance).toBe(100);
      expect(updated.credits).toBe(100);

      const records = await db.select().from(creditRecords).where(eq(creditRecords.userId, u.id));
      expect(records).toHaveLength(1);
      expect(records[0].type).toBe("signup_bonus");
      expect(records[0].amount).toBe(100);
    });

    it("stores metadata", async () => {
      const u = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
      await addPermanentCredits(u.id, 500, "purchase", {
        orderId: "order-123",
        packageId: "professional",
      });

      const [rec] = await db.select().from(creditRecords).where(eq(creditRecords.userId, u.id));
      expect((rec.metadata as Record<string, unknown>).orderId).toBe("order-123");
    });

    it("preserves both concurrent top-ups without losing updates", async () => {
      const u = await createTestUser({ dailyBalance: 0, permanentBalance: 0 });
      await Promise.all([
        addPermanentCredits(u.id, 50, "purchase"),
        addPermanentCredits(u.id, 70, "purchase"),
      ]);
      const updated = await fetchUser(u.id);
      expect(updated.permanentBalance).toBe(120);
      expect(updated.credits).toBe(120);
    });
  });

  describe("spendCreditsDirect", () => {
    it("prefers daily pool and writes metadata", async () => {
      const today = new Date().toISOString().slice(0, 10);
      const u = await createTestUser({
        dailyBalance: 40,
        permanentBalance: 100,
        dailyGrantedAt: today,
      });
      const res = await spendCreditsDirect({
        userId: u.id,
        amount: 50,
        type: "inpaint",
      });
      expect(res.fromDaily).toBe(40);
      expect(res.fromPermanent).toBe(10);

      const updated = await fetchUser(u.id);
      expect(updated.dailyBalance).toBe(0);
      expect(updated.permanentBalance).toBe(90);
      expect(updated.credits).toBe(90);
    });

    it("throws on insufficient", async () => {
      const today = new Date().toISOString().slice(0, 10);
      const u = await createTestUser({
        dailyBalance: 5,
        permanentBalance: 5,
        dailyGrantedAt: today,
      });
      await expect(
        spendCreditsDirect({ userId: u.id, amount: 50, type: "upscale" }),
      ).rejects.toThrow(/Insufficient/);
    });
  });

  describe("ensureSubscriptionAllowance", () => {
    it("refreshes annual subscriptions on their internal monthly anniversary", async () => {
      const now = new Date();
      const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const previousMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
      const annualPeriodEnd = new Date(
        Date.UTC(previousMonthStart.getUTCFullYear() + 1, previousMonthStart.getUTCMonth(), 1),
      );
      const u = await createTestUser({
        dailyBalance: 0,
        subscriptionBalance: 4000,
        permanentBalance: 100,
        subscriptionGrantedAt: formatUtcDate(previousMonthStart),
        membershipTier: "pro",
        membershipStatus: "active",
        subscriptionBillingInterval: "annual",
      });

      await db
        .update(user)
        .set({
          subscriptionCurrentPeriodStart: previousMonthStart,
          subscriptionCurrentPeriodEnd: annualPeriodEnd,
        })
        .where(eq(user.id, u.id));

      await db.transaction((tx) => ensureSubscriptionAllowance(tx, u.id));

      const updated = await fetchUser(u.id);
      expect(updated.subscriptionBalance).toBe(10000);
      expect(updated.permanentBalance).toBe(100);
      expect(updated.credits).toBe(10100);
      expect(updated.subscriptionGrantedAt).toBe(formatUtcDate(currentMonthStart));

      const records = await db.select().from(creditRecords).where(eq(creditRecords.userId, u.id));
      expect(records).toHaveLength(2);
      expect(records.map((record) => record.type)).toEqual([
        "subscription_expire",
        "subscription_grant",
      ]);
      expect(records[0]).toMatchObject({
        amount: -4000,
        balanceBefore: 4100,
        balanceAfter: 100,
      });
      expect(records[1]).toMatchObject({
        amount: 10000,
        balanceBefore: 100,
        balanceAfter: 10100,
      });
    });
  });
});
