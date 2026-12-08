import { ASSET_TYPES, BERRYON_ACCOUNT_LIMITS } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { createTestUser } from "../test/setup";
import {
  checkWorkspaceStorageQuota,
  decrementAssetStorageUsage,
  decrementCanvasUpload,
  getWorkspaceStorageUsage,
  incrementAssetStorageUsage,
  incrementCanvasUpload,
  isMeteredAssetType,
} from "./storage-service";

const FREE_WORKSPACE_LIMIT = BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes;

describe("storage-service", () => {
  describe("isMeteredAssetType", () => {
    it("accepts every shared asset type, including audio, and rejects unknown stored strings", () => {
      expect(ASSET_TYPES).toEqual(["image", "video", "audio", "prompt"]);
      for (const type of ASSET_TYPES) expect(isMeteredAssetType(type)).toBe(true);
      for (const type of ["", "IMAGE", "model", "audio ", "unknown-type"]) {
        expect(isMeteredAssetType(type)).toBe(false);
      }
    });
  });

  describe("getWorkspaceStorageUsage", () => {
    it("returns zero usage and the free workspace limit for a new user", async () => {
      const user = await createTestUser();
      const usage = await getWorkspaceStorageUsage(user.id);
      expect(usage.totalBytes).toBe(0);
      expect(usage.imageCount).toBe(0);
      expect(usage.videoCount).toBe(0);
      expect(usage.promptCount).toBe(0);
      expect(usage.canvasUploadBytes).toBe(0);
      expect(usage.canvasUploadCount).toBe(0);
      expect(usage.workspaceStorageBytes).toBe(0);
      expect(usage.workspaceStorageLimitBytes).toBe(FREE_WORKSPACE_LIMIT);
    });

    it("uses the active plan tier for workspace storage limits", async () => {
      const pro = await createTestUser({ planTier: "pro", subscriptionStatus: "active" });
      const pastDuePro = await createTestUser({
        planTier: "pro",
        subscriptionStatus: "past_due",
      });
      const studio = await createTestUser({
        planTier: "studio",
        subscriptionStatus: "active",
      });

      await expect(getWorkspaceStorageUsage(pro.id)).resolves.toMatchObject({
        workspaceStorageLimitBytes: BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes,
      });
      await expect(getWorkspaceStorageUsage(pastDuePro.id)).resolves.toMatchObject({
        workspaceStorageLimitBytes: BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes,
      });
      await expect(getWorkspaceStorageUsage(studio.id)).resolves.toMatchObject({
        workspaceStorageLimitBytes: BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes,
      });
    });
  });

  describe("asset storage counters", () => {
    it("creates and increments asset-library usage", async () => {
      const user = await createTestUser();
      await incrementAssetStorageUsage(user.id, "image", 1024);
      await incrementAssetStorageUsage(user.id, "video", 2048);

      const usage = await getWorkspaceStorageUsage(user.id);
      expect(usage.totalBytes).toBe(3072);
      expect(usage.imageCount).toBe(1);
      expect(usage.videoCount).toBe(1);
      expect(usage.workspaceStorageBytes).toBe(3072);
    });

    it("counts audio bytes toward total storage without a per-type counter", async () => {
      const user = await createTestUser();
      await incrementAssetStorageUsage(user.id, "audio", 4096);
      await incrementAssetStorageUsage(user.id, "prompt", 11);

      const usage = await getWorkspaceStorageUsage(user.id);
      expect(usage.totalBytes).toBe(4107);
      expect(usage.imageCount).toBe(0);
      expect(usage.videoCount).toBe(0);
      expect(usage.promptCount).toBe(1);
      expect(usage.workspaceStorageBytes).toBe(4107);

      await decrementAssetStorageUsage(user.id, "audio", 4096);
      const afterDelete = await getWorkspaceStorageUsage(user.id);
      expect(afterDelete.totalBytes).toBe(11);
      expect(afterDelete.promptCount).toBe(1);
    });

    it("decrements asset-library usage without underflow", async () => {
      const user = await createTestUser();
      await incrementAssetStorageUsage(user.id, "image", 2048);
      await decrementAssetStorageUsage(user.id, "image", 4096);

      const usage = await getWorkspaceStorageUsage(user.id);
      expect(usage.totalBytes).toBe(0);
      expect(usage.imageCount).toBe(0);
      expect(usage.workspaceStorageBytes).toBe(0);
    });
  });

  describe("canvas upload counters", () => {
    it("increments canvas upload bytes and count", async () => {
      const user = await createTestUser();
      await incrementCanvasUpload(user.id, 5_000_000);
      const usage = await getWorkspaceStorageUsage(user.id);
      expect(usage.canvasUploadBytes).toBe(5_000_000);
      expect(usage.canvasUploadCount).toBe(1);
      expect(usage.workspaceStorageBytes).toBe(5_000_000);
    });

    it("decrements canvas upload usage without underflow", async () => {
      const user = await createTestUser();
      await incrementCanvasUpload(user.id, 5_000_000);
      await decrementCanvasUpload(user.id, 9_999_999);
      const usage = await getWorkspaceStorageUsage(user.id);
      expect(usage.canvasUploadBytes).toBe(0);
      expect(usage.canvasUploadCount).toBe(0);
      expect(usage.workspaceStorageBytes).toBe(0);
    });
  });

  describe("checkWorkspaceStorageQuota", () => {
    it("allows uploads inside the workspace quota", async () => {
      const user = await createTestUser();
      const result = await checkWorkspaceStorageQuota(user.id, 1024);
      expect(result.allowed).toBe(true);
      expect(result.limitBytes).toBe(FREE_WORKSPACE_LIMIT);
    });

    it("rejects uploads when combined asset and canvas usage would exceed quota", async () => {
      const user = await createTestUser();
      await incrementAssetStorageUsage(user.id, "image", 1_000_000);
      await incrementCanvasUpload(user.id, FREE_WORKSPACE_LIMIT - 1_000_500);

      const result = await checkWorkspaceStorageQuota(user.id, 1000);
      expect(result.allowed).toBe(false);
      expect(result.currentBytes).toBe(FREE_WORKSPACE_LIMIT - 500);
      expect(result.limitBytes).toBe(FREE_WORKSPACE_LIMIT);
    });

    it("allows larger workspace usage for active paid members", async () => {
      const user = await createTestUser({
        planTier: "starter",
        subscriptionStatus: "active",
      });
      const threeGiB = 3 * 1024 * 1024 * 1024;
      const result = await checkWorkspaceStorageQuota(user.id, threeGiB);
      expect(result.allowed).toBe(true);
      expect(result.limitBytes).toBe(BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes);
    });
  });
});
