import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { creditRecords, user } from "../db/schema";
import { cleanupDatabase, createTestUser } from "../test/setup";
import { addCredits, deductCredits } from "./credits-service";

describe("credits-service", () => {
  beforeEach(async () => {
    await cleanupDatabase();
  });

  describe("addCredits", () => {
    it("should add credits and create audit record", async () => {
      const testUser = await createTestUser({ credits: 0 });

      const result = await addCredits(testUser.id, 100, "signup_bonus");

      expect(result.balanceBefore).toBe(0);
      expect(result.balanceAfter).toBe(100);

      // Verify user balance updated
      const [updated] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updated.credits).toBe(100);

      // Verify audit record created
      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(1);
      expect(records[0].type).toBe("signup_bonus");
      expect(records[0].amount).toBe(100);
      expect(records[0].balanceBefore).toBe(0);
      expect(records[0].balanceAfter).toBe(100);
    });

    it("should store metadata in audit record", async () => {
      const testUser = await createTestUser({ credits: 0 });

      await addCredits(testUser.id, 500, "purchase", {
        orderId: "order-123",
        packageId: "professional",
      });

      const [record] = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(record.metadata).toEqual({
        orderId: "order-123",
        packageId: "professional",
      });
    });

    it("should stack credits correctly", async () => {
      const testUser = await createTestUser({ credits: 50 });

      const result = await addCredits(testUser.id, 200, "purchase");

      expect(result.balanceBefore).toBe(50);
      expect(result.balanceAfter).toBe(250);
    });

    it("should preserve both concurrent top-ups without losing updates", async () => {
      const testUser = await createTestUser({ credits: 50 });

      const results = await Promise.allSettled([
        addCredits(testUser.id, 200, "purchase"),
        addCredits(testUser.id, 300, "purchase"),
      ]);

      const fulfilled = results.filter((result) => result.status === "fulfilled");
      const rejected = results.filter((result) => result.status === "rejected");

      expect(fulfilled).toHaveLength(2);
      expect(rejected).toHaveLength(0);

      const [updated] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updated.credits).toBe(550);

      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(2);
      expect(records.map((record) => record.amount).sort((a, b) => a - b)).toEqual([200, 300]);
    });

    it("should lock the user row before reading credits in the tx add path", async () => {
      const fakeTx = {
        execute: vi.fn().mockResolvedValue([{ credits: 100 }]),
        select: vi.fn(() => {
          throw new Error("non-locking select used");
        }),
        update: vi.fn(() => ({
          set: vi.fn(() => ({
            where: vi.fn().mockResolvedValue(undefined),
          })),
        })),
        insert: vi.fn(() => ({
          values: vi.fn().mockResolvedValue(undefined),
        })),
      };

      await expect(
        addCredits(`test-user-id-${randomUUID()}`, 50, "purchase", undefined, fakeTx as any),
      ).resolves.toEqual({
        balanceBefore: 100,
        balanceAfter: 150,
      });
    });
  });

  describe("deductCredits", () => {
    it("should deduct credits and create audit record", async () => {
      const testUser = await createTestUser({ credits: 1000 });

      const result = await deductCredits(testUser.id, 50, "generation", {
        model: "nano-banana-2",
        projectId: "proj-1",
      });

      expect(result.balanceBefore).toBe(1000);
      expect(result.balanceAfter).toBe(950);

      // Verify user balance updated
      const [updated] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updated.credits).toBe(950);

      // Verify audit record (amount is negative for deductions)
      const [record] = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(record.amount).toBe(-50);
      expect(record.type).toBe("generation");
    });

    it("should throw when insufficient credits", async () => {
      const testUser = await createTestUser({ credits: 10 });

      await expect(deductCredits(testUser.id, 50, "generation")).rejects.toThrow(
        "Insufficient credits",
      );

      // Verify balance unchanged
      const [updated] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updated.credits).toBe(10);

      // Verify no audit record created
      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(0);
    });

    it("should throw for non-existent user", async () => {
      await expect(
        deductCredits(`non-existent-user-${randomUUID()}`, 50, "generation"),
      ).rejects.toThrow("User not found");
    });

    it("should allow only one concurrent deduction to succeed against the same balance", async () => {
      const testUser = await createTestUser({ credits: 100 });

      const results = await Promise.allSettled([
        deductCredits(testUser.id, 80, "generation"),
        deductCredits(testUser.id, 80, "generation"),
      ]);

      const fulfilled = results.filter((result) => result.status === "fulfilled");
      const rejected = results.filter((result) => result.status === "rejected");

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0]).toMatchObject({
        reason: expect.objectContaining({
          message: "Insufficient credits",
        }),
      });

      const [updated] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updated.credits).toBe(20);

      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(1);
      expect(records[0].amount).toBe(-80);
      expect(records[0].balanceBefore).toBe(100);
      expect(records[0].balanceAfter).toBe(20);
    });

    it("should lock the user row before reading credits in the tx deduction path", async () => {
      const fakeTx = {
        execute: vi.fn().mockResolvedValue([{ credits: 100 }]),
        select: vi.fn(() => {
          throw new Error("non-locking select used");
        }),
        update: vi.fn(() => ({
          set: vi.fn(() => ({
            where: vi.fn().mockResolvedValue(undefined),
          })),
        })),
        insert: vi.fn(() => ({
          values: vi.fn().mockResolvedValue(undefined),
        })),
      };

      await expect(
        deductCredits(`test-user-id-${randomUUID()}`, 50, "generation", undefined, fakeTx as any),
      ).resolves.toEqual({
        balanceBefore: 100,
        balanceAfter: 50,
      });
    });
  });
});
