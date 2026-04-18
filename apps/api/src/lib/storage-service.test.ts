import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { createTestUser } from "../test/setup";
import {
  checkStorageQuota,
  decrementStorageUsage,
  getStorageUsage,
  incrementStorageUsage,
} from "./storage-service";

describe("storage-service", () => {
  describe("getStorageUsage", () => {
    it("should return zero usage for new user", async () => {
      const user = await createTestUser();
      const usage = await getStorageUsage(user.id);
      expect(usage.totalBytes).toBe(0);
      expect(usage.imageCount).toBe(0);
      expect(usage.videoCount).toBe(0);
      expect(usage.promptCount).toBe(0);
    });
  });

  describe("incrementStorageUsage", () => {
    it("should create usage row on first increment", async () => {
      const user = await createTestUser();
      await incrementStorageUsage(user.id, "image", 1024);

      const usage = await getStorageUsage(user.id);
      expect(usage.totalBytes).toBe(1024);
      expect(usage.imageCount).toBe(1);
    });

    it("should increment existing usage", async () => {
      const user = await createTestUser();
      await incrementStorageUsage(user.id, "image", 1024);
      await incrementStorageUsage(user.id, "video", 2048);

      const usage = await getStorageUsage(user.id);
      expect(usage.totalBytes).toBe(3072);
      expect(usage.imageCount).toBe(1);
      expect(usage.videoCount).toBe(1);
    });
  });

  describe("decrementStorageUsage", () => {
    it("should decrement usage", async () => {
      const user = await createTestUser();
      await incrementStorageUsage(user.id, "image", 2048);
      await decrementStorageUsage(user.id, "image", 1024);

      const usage = await getStorageUsage(user.id);
      expect(usage.totalBytes).toBe(1024);
      expect(usage.imageCount).toBe(0);
    });
  });

  describe("checkStorageQuota", () => {
    it("should allow upload within quota", async () => {
      const user = await createTestUser();
      const result = await checkStorageQuota(user.id, 1024);
      expect(result.allowed).toBe(true);
    });

    it("should reject upload exceeding quota", async () => {
      const user = await createTestUser();
      const twoGB = 2 * 1024 * 1024 * 1024;
      const result = await checkStorageQuota(user.id, twoGB);
      expect(result.allowed).toBe(false);
      expect(result.currentBytes).toBe(0);
      expect(result.limitBytes).toBeGreaterThan(0);
    });

    it("should respect per-user storage override", async () => {
      const db = getDb();
      const user = await createTestUser();
      await db.execute(
        sql`UPDATE "user" SET storage_limit_bytes = 500 WHERE id = ${user.id}`,
      );

      const result = await checkStorageQuota(user.id, 1024);
      expect(result.allowed).toBe(false);
      expect(result.limitBytes).toBe(500);
    });
  });
});
