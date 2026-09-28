import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { createTestUser } from "../test/setup";
import { getAllFeedback, getUsers, grantCredits, updateFeedbackStatus } from "./admin";

describe("admin", () => {
  describe("getUsers", () => {
    it("should return paginated user list", async () => {
      await createTestUser({ name: "Alice", email: "alice@test.com" });
      await createTestUser({ name: "Bob", email: "bob@test.com" });
      await createTestUser({ name: "Charlie", email: "charlie@test.com" });

      const result = await getUsers(1, 2);

      expect(result.users).toHaveLength(2);
      expect(result.total).toBe(3);
    });

    it("should search users by email", async () => {
      await createTestUser({ name: "Alice", email: "alice@test.com" });
      await createTestUser({ name: "Bob", email: "bob@test.com" });

      const result = await getUsers(1, 10, "alice");

      expect(result.users).toHaveLength(1);
      expect(result.users[0].email).toBe("alice@test.com");
    });

    it("should search users by name", async () => {
      await createTestUser({ name: "Alice", email: "alice@test.com" });
      await createTestUser({ name: "Bob", email: "bob@test.com" });

      const result = await getUsers(1, 10, "Bob");

      expect(result.users).toHaveLength(1);
      expect(result.users[0].name).toBe("Bob");
    });

    it("should include exact plan, effective access, and ban state", async () => {
      const testUser = await createTestUser({
        name: "Past Due Creator",
        email: "creator@test.com",
        planTier: "creator",
        subscriptionStatus: "past_due",
        subscriptionBillingInterval: "annual",
      });
      const db = getDb();
      await db.execute(sql`
        UPDATE "user"
        SET banned = TRUE, ban_reason = 'signup abuse'
        WHERE id = ${testUser.id}
      `);

      const result = await getUsers(1, 10, "creator@test.com");

      expect(result.users[0]).toMatchObject({
        planTier: "creator",
        subscriptionStatus: "past_due",
        subscriptionBillingInterval: "annual",
        banned: true,
      });
    });
  });

  describe("grantCredits", () => {
    it("should add credits to a user", async () => {
      const testUser = await createTestUser({ credits: 100 });

      await grantCredits(testUser.id, 200, "Admin test grant");

      const db = getDb();
      const [updated] = await db.execute(sql`SELECT credits FROM "user" WHERE id = ${testUser.id}`);
      expect((updated as { credits: number }).credits).toBe(300);
    });

    it("should throw for non-existent user", async () => {
      await expect(grantCredits("non-existent-id", 100, "test")).rejects.toThrow();
    });
  });

  describe("getAllFeedback", () => {
    it("should return paginated feedback from all users", async () => {
      const user1 = await createTestUser({ name: "Alice", email: "alice@test.com" });
      const user2 = await createTestUser({ name: "Bob", email: "bob@test.com" });

      const db = getDb();
      await db.execute(sql`
        INSERT INTO "feedback" (user_id, type, message, status)
        VALUES
          (${user1.id}, 'bug', 'Bug report 1', 'open'),
          (${user2.id}, 'feature', 'Feature request', 'open'),
          (${user1.id}, 'general', 'General feedback', 'open')
      `);

      const result = await getAllFeedback(1, 10);

      expect(result.records).toHaveLength(3);
      expect(result.total).toBe(3);
      expect(result.records.find((record) => record.message === "Feature request")).toMatchObject({
        userId: user2.id,
        user: { name: "Bob", email: "bob@test.com" },
      });
    });

    it("should filter feedback by status", async () => {
      const testUser = await createTestUser();

      const db = getDb();
      await db.execute(sql`
        INSERT INTO "feedback" (user_id, type, message, status)
        VALUES
          (${testUser.id}, 'bug', 'Open bug', 'open'),
          (${testUser.id}, 'bug', 'Resolved bug', 'resolved')
      `);

      const result = await getAllFeedback(1, 10, "open");

      expect(result.records).toHaveLength(1);
      expect(result.records[0].message).toBe("Open bug");
    });
  });

  describe("updateFeedbackStatus", () => {
    it("should update feedback status and admin notes", async () => {
      const testUser = await createTestUser();

      const db = getDb();
      const [inserted] = await db.execute(sql`
        INSERT INTO "feedback" (user_id, type, message, status)
        VALUES (${testUser.id}, 'bug', 'Bug report', 'open')
        RETURNING id
      `);
      const feedbackId = (inserted as { id: string }).id;

      const updated = await updateFeedbackStatus(feedbackId, "resolved", "Fixed in v1.2");

      expect(updated.status).toBe("resolved");
      expect(updated.adminNotes).toBe("Fixed in v1.2");
    });

    it("should throw for non-existent feedback", async () => {
      await expect(
        updateFeedbackStatus("00000000-0000-0000-0000-000000000000", "resolved"),
      ).rejects.toThrow("Feedback not found");
    });
  });
});
