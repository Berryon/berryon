import { CANVAS_STORAGE_LIMITS } from "@repo/shared";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { createTestUser } from "../test/setup";
import {
  checkCanvasStorageQuota,
  checkStorageQuota,
  decrementCanvasUpload,
  decrementStorageUsage,
  getCanvasStorageUsage,
  getStorageUsage,
  incrementCanvasUpload,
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
      await db.execute(sql`UPDATE "user" SET storage_limit_bytes = 500 WHERE id = ${user.id}`);

      const result = await checkStorageQuota(user.id, 1024);
      expect(result.allowed).toBe(false);
      expect(result.limitBytes).toBe(500);
    });
  });

  describe("canvas storage", () => {
    it("returns zero canvas usage for a fresh user", async () => {
      const user = await createTestUser();
      const usage = await getCanvasStorageUsage(user.id);
      expect(usage.canvasUploadBytes).toBe(0);
      expect(usage.canvasUploadCount).toBe(0);
      expect(usage.canvasLimitBytes).toBe(CANVAS_STORAGE_LIMITS.free);
    });

    it("increments canvas upload bytes and count", async () => {
      const user = await createTestUser();
      await incrementCanvasUpload(user.id, 5_000_000);
      const usage = await getCanvasStorageUsage(user.id);
      expect(usage.canvasUploadBytes).toBe(5_000_000);
      expect(usage.canvasUploadCount).toBe(1);
    });

    it("checkCanvasStorageQuota allows under-limit uploads", async () => {
      const user = await createTestUser();
      await incrementCanvasUpload(user.id, 1_000_000);
      const result = await checkCanvasStorageQuota(user.id, 1_000_000);
      expect(result.allowed).toBe(true);
    });

    it("checkCanvasStorageQuota rejects over-limit uploads", async () => {
      const user = await createTestUser();
      await incrementCanvasUpload(user.id, CANVAS_STORAGE_LIMITS.free - 1000);
      const result = await checkCanvasStorageQuota(user.id, 2000);
      expect(result.allowed).toBe(false);
      expect(result.currentBytes).toBe(CANVAS_STORAGE_LIMITS.free - 1000);
      expect(result.limitBytes).toBe(CANVAS_STORAGE_LIMITS.free);
    });

    it("decrementCanvasUpload reduces bytes and count, never below zero", async () => {
      const user = await createTestUser();
      await incrementCanvasUpload(user.id, 5_000_000);
      await decrementCanvasUpload(user.id, 5_000_000);
      const afterDecrement = await getCanvasStorageUsage(user.id);
      expect(afterDecrement.canvasUploadBytes).toBe(0);
      expect(afterDecrement.canvasUploadCount).toBe(0);

      // underflow guard — decrement past zero should stay at zero
      await decrementCanvasUpload(user.id, 999_999);
      const afterUnderflow = await getCanvasStorageUsage(user.id);
      expect(afterUnderflow.canvasUploadBytes).toBe(0);
      expect(afterUnderflow.canvasUploadCount).toBe(0);
    });

    it("respects per-user canvasStorageLimitBytes override", async () => {
      const db = getDb();
      const user = await createTestUser();
      await db.execute(
        sql`UPDATE "user" SET canvas_storage_limit_bytes = 1024 WHERE id = ${user.id}`,
      );
      const usage = await getCanvasStorageUsage(user.id);
      expect(usage.canvasLimitBytes).toBe(1024);
    });
  });
});
