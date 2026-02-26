import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db";
import { creditRecords, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import { addCredits, deductCredits } from "./credits-service";

describe("credits-service", () => {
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
  });

  describe("deductCredits", () => {
    it("should deduct credits and create audit record", async () => {
      const testUser = await createTestUser({ credits: 1000 });

      const result = await deductCredits(testUser.id, 50, "generation", {
        model: "gemini-2.5-flash-image",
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
      await expect(deductCredits("non-existent-user", 50, "generation")).rejects.toThrow(
        "User not found",
      );
    });
  });
});
