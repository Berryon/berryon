import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db";
import { feedback } from "../db/schema";
import { createTestUser } from "../test/setup";
import { createFeedback, getFeedbackByUser } from "./feedback";

describe("feedback", () => {
  describe("createFeedback", () => {
    it("should create a feedback record", async () => {
      const testUser = await createTestUser();

      const result = await createFeedback(testUser.id, "bug", "The app crashes on mobile");

      expect(result.userId).toBe(testUser.id);
      expect(result.type).toBe("bug");
      expect(result.message).toBe("The app crashes on mobile");
      expect(result.status).toBe("open");
    });

    it("should create feedback for different types", async () => {
      const testUser = await createTestUser();

      const bugFeedback = await createFeedback(testUser.id, "bug", "Something is broken here");
      const featureFeedback = await createFeedback(
        testUser.id,
        "feature",
        "Please add dark mode support",
      );

      expect(bugFeedback.type).toBe("bug");
      expect(featureFeedback.type).toBe("feature");

      const records = await db.select().from(feedback).where(eq(feedback.userId, testUser.id));
      expect(records).toHaveLength(2);
    });
  });

  describe("getFeedbackByUser", () => {
    it("should return paginated feedback for a user", async () => {
      const testUser = await createTestUser();

      await createFeedback(testUser.id, "bug", "Bug report 1 has a long description");
      await createFeedback(testUser.id, "feature", "Feature request to add zoom");
      await createFeedback(testUser.id, "general", "General feedback about performance");

      const result = await getFeedbackByUser(testUser.id, 1, 2);

      expect(result.records).toHaveLength(2);
      expect(result.total).toBe(3);
    });

    it("should return empty results for user with no feedback", async () => {
      const testUser = await createTestUser();

      const result = await getFeedbackByUser(testUser.id, 1, 10);

      expect(result.records).toHaveLength(0);
      expect(result.total).toBe(0);
    });
  });
});
