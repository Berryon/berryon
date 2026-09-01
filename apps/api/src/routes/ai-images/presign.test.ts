/**
 * Presigned Upload URL Route Tests
 * Tests for POST /api/ai-images/presign and /api/ai-images/presign/confirm endpoints
 */

import {
  BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES,
  MAX_UPLOAD_SIZE,
  PRESIGN_RATE_LIMIT,
} from "@repo/shared";
import type {
  ApiFailure,
  ApiSuccess,
  ConfirmUploadResponse,
  PresignUploadResponse,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages } from "../../db/schema";
import { resetRateLimitStore } from "../../lib/rate-limit";
import { incrementCanvasUpload } from "../../lib/storage-service";
import { servicesMiddleware } from "../../middleware/services";
import { MockR2Service, createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

type PresignResponse = ApiSuccess<PresignUploadResponse> | ApiFailure;
type ConfirmResponse = ApiSuccess<ConfirmUploadResponse> | ApiFailure;
const FREE_WORKSPACE_LIMIT = BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free;

// Mock the mock-session module to return test user
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: {
      id: "test-user-id",
      name: "Test User",
      email: "test@example.com",
    },
    session: {
      id: "test-session-id",
    },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

// Import after mock setup
import presignRoute from "./presign";

// Create a test app with mock services
function createTestApp(mockR2?: MockR2Service) {
  const { r2Service } = createMockServices();
  const app = new Hono();

  app.use("*", servicesMiddleware({ r2Service: mockR2 ?? r2Service }));
  app.route("/presign", presignRoute);

  return { app, r2Service: mockR2 ?? r2Service };
}

describe("Presigned Upload Routes", () => {
  let testUser: { id: string; name: string; email: string; credits: number };
  let testProject: { id: string; name: string; userId: string };

  beforeEach(async () => {
    resetRateLimitStore();
    await cleanupDatabase();
    testUser = await createTestUser({ id: "test-user-id" });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /presign", () => {
    it("should return a JPEG presigned URL with a matching extension", async () => {
      const mockR2 = new MockR2Service();
      const { app } = createTestApp(mockR2);

      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          filename: "test-image.jpg",
          contentType: "image/jpeg",
          fileSize: 1024 * 1024, // 1MB
          width: 800,
          height: 600,
        }),
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as PresignResponse;
      expect(json.success).toBe(true);

      if (json.success) {
        expect(json.data.uploadUrl).toBeDefined();
        expect(json.data.cdnUrl).toBeDefined();
        expect(json.data.key).toContain(`projects/${testProject.id}/images/`);
        expect(json.data.key).toMatch(/\.jpg$/);
        expect(json.data.expiresIn).toBeGreaterThan(0);
      }
    });

    it("should reject invalid content type", async () => {
      const { app } = createTestApp();

      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          filename: "test.pdf",
          contentType: "application/pdf",
          fileSize: 1024,
        }),
      });

      expect(res.status).toBe(400);
    });

    it("should reject file size exceeding limit", async () => {
      const { app } = createTestApp();

      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          filename: "huge.png",
          contentType: "image/png",
          fileSize: MAX_UPLOAD_SIZE + 1000, // Over limit
        }),
      });

      expect(res.status).toBe(400);
    });

    it("should reject non-existent project", async () => {
      const { app } = createTestApp();

      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: "00000000-0000-0000-0000-000000000000",
          filename: "test.png",
          contentType: "image/png",
          fileSize: 1024,
        }),
      });

      expect(res.status).toBe(404);
    });

    it("should reject project owned by another user", async () => {
      // Create another user and their project
      const otherUser = await createTestUser({ id: "other-user-id" });
      const otherProject = await createTestProject(otherUser.id);

      const { app } = createTestApp();

      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: otherProject.id,
          filename: "test.png",
          contentType: "image/png",
          fileSize: 1024,
        }),
      });

      expect(res.status).toBe(403);
    });

    it("should return 503 when R2 is not configured", async () => {
      const mockR2 = new MockR2Service();
      mockR2.setConfigured(false);
      const { app } = createTestApp(mockR2);

      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          filename: "test.png",
          contentType: "image/png",
          fileSize: 1024,
        }),
      });

      expect(res.status).toBe(503);
    });

    it("returns 429 after exceeding the per-second burst limit", async () => {
      const { app } = createTestApp();
      const validBody = {
        projectId: testProject.id,
        filename: "x.png",
        contentType: "image/png",
        fileSize: 1024,
      };

      // Burst within a single second — these all share one rate-limit window.
      for (let i = 0; i < PRESIGN_RATE_LIMIT.perSecond; i++) {
        const ok = await app.request("/presign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(validBody),
        });
        expect(ok.status).toBe(200);
      }

      const limited = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });
      expect(limited.status).toBe(429);
      const json = (await limited.json()) as ApiFailure;
      expect(json.success).toBe(false);
      if (!json.success) expect(json.error.code).toBe("RATE_LIMITED");
    });

    it("returns 402 INSUFFICIENT_STORAGE when workspace quota would be exceeded", async () => {
      await incrementCanvasUpload(testUser.id, FREE_WORKSPACE_LIMIT - 1024);

      const { app } = createTestApp();
      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          filename: "x.png",
          contentType: "image/png",
          fileSize: 2048,
        }),
      });

      expect(res.status).toBe(402);
      const json = (await res.json()) as ApiFailure;
      if (!json.success) expect(json.error.code).toBe("INSUFFICIENT_STORAGE");
    });

    it("succeeds when freeing quota first", async () => {
      await incrementCanvasUpload(testUser.id, FREE_WORKSPACE_LIMIT - 1024);
      const { decrementCanvasUpload } = await import("../../lib/storage-service");
      await decrementCanvasUpload(testUser.id, FREE_WORKSPACE_LIMIT - 1024);

      const { app } = createTestApp();
      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          filename: "x.png",
          contentType: "image/png",
          fileSize: 2048,
        }),
      });
      expect(res.status).toBe(200);
    });
  });

  describe("POST /presign/confirm", () => {
    it("should create database record for confirmed upload", async () => {
      const mockR2 = new MockR2Service();
      const key = `projects/${testProject.id}/images/1234567890-abc123.png`;
      mockR2.setHeadSize(key, 1024 * 1024);
      const { app } = createTestApp(mockR2);

      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          key,
          filename: "test-image.png",
          contentType: "image/png",
          fileSize: 1024 * 1024,
          width: 800,
          height: 600,
        }),
      });

      expect(res.status).toBe(201);
      const json = (await res.json()) as ConfirmResponse;
      expect(json.success).toBe(true);

      if (json.success) {
        expect(json.data.id).toBeDefined();
        expect(json.data.r2Url).toContain(key);
        expect(json.data.width).toBe(800);
        expect(json.data.height).toBe(600);
        expect(json.data.fileSize).toBe(1024 * 1024);
        expect(json.data.mimeType).toBe("image/png");
        expect(json.data.originalFileName).toBe("test-image.png");

        // Verify database record
        const db = getDb();
        const [record] = await db.select().from(aiImages).where(eq(aiImages.id, json.data.id));

        expect(record).toBeDefined();
        expect(record.source).toBe("upload");
        expect(record.creditsUsed).toBe(0);
        expect(record.status).toBe("completed");
      }
    });

    it("should reject key not matching project", async () => {
      const { app } = createTestApp();

      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          key: "projects/other-project/images/123.png",
          filename: "test.png",
          contentType: "image/png",
          fileSize: 1024,
          width: 100,
          height: 100,
        }),
      });

      expect(res.status).toBe(403);
    });

    it("should reject non-existent project", async () => {
      const fakeProjectId = "00000000-0000-0000-0000-000000000000";
      const { app } = createTestApp();

      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: fakeProjectId,
          key: `projects/${fakeProjectId}/images/123.png`,
          filename: "test.png",
          contentType: "image/png",
          fileSize: 1024,
          width: 100,
          height: 100,
        }),
      });

      expect(res.status).toBe(404);
    });

    it("should reject project owned by another user", async () => {
      // Create another user and their project
      const otherUser = await createTestUser({ id: "other-user-confirm-id" });
      const otherProject = await createTestProject(otherUser.id);

      const { app } = createTestApp();

      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: otherProject.id,
          key: `projects/${otherProject.id}/images/123.png`,
          filename: "test.png",
          contentType: "image/png",
          fileSize: 1024,
          width: 100,
          height: 100,
        }),
      });

      expect(res.status).toBe(403);
    });

    it("rejects and DELETEs when HEAD reports a larger object than declared", async () => {
      const mockR2 = new MockR2Service();
      const key = `projects/${testProject.id}/images/x.png`;
      mockR2.setHeadSize(key, 50 * 1024 * 1024);
      const deleteSpy = vi.spyOn(mockR2, "delete");

      const { app } = createTestApp(mockR2);

      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          key,
          filename: "x.png",
          contentType: "image/png",
          fileSize: 1024 * 1024,
          width: 100,
          height: 100,
        }),
      });

      expect(res.status).toBe(400);
      const json = (await res.json()) as ApiFailure;
      if (!json.success) expect(json.error.code).toBe("UPLOAD_SIZE_MISMATCH");
      expect(deleteSpy).toHaveBeenCalledWith(key);

      const db = getDb();
      const rows = await db.select().from(aiImages).where(eq(aiImages.r2Key, key));
      expect(rows).toHaveLength(0);
    });

    it("rejects and DELETEs when confirm would exceed workspace quota", async () => {
      await incrementCanvasUpload(testUser.id, FREE_WORKSPACE_LIMIT - 100);
      const mockR2 = new MockR2Service();
      const key = `projects/${testProject.id}/images/quota.png`;
      mockR2.setHeadSize(key, 200);
      const deleteSpy = vi.spyOn(mockR2, "delete");

      const { app } = createTestApp(mockR2);

      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          key,
          filename: "quota.png",
          contentType: "image/png",
          fileSize: 200,
          width: 100,
          height: 100,
        }),
      });

      expect(res.status).toBe(402);
      const json = (await res.json()) as ApiFailure;
      if (!json.success) expect(json.error.code).toBe("INSUFFICIENT_STORAGE");
      expect(deleteSpy).toHaveBeenCalledWith(key);

      const db = getDb();
      const rows = await db.select().from(aiImages).where(eq(aiImages.r2Key, key));
      expect(rows).toHaveLength(0);
    });

    it("accepts when HEAD reports a smaller object (partial upload), records actual size", async () => {
      const mockR2 = new MockR2Service();
      const key = `projects/${testProject.id}/images/y.png`;
      mockR2.setHeadSize(key, 500_000);

      const { app } = createTestApp(mockR2);

      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          key,
          filename: "y.png",
          contentType: "image/png",
          fileSize: 1024 * 1024,
          width: 100,
          height: 100,
        }),
      });

      expect(res.status).toBe(201);
      const db = getDb();
      const [row] = await db.select().from(aiImages).where(eq(aiImages.r2Key, key));
      expect(row.fileSize).toBe(500_000);
    });

    it("increments workspace storage by actual canvas upload size on successful confirm", async () => {
      const mockR2 = new MockR2Service();
      const key = `projects/${testProject.id}/images/z.png`;
      mockR2.setHeadSize(key, 700_000);

      const { app } = createTestApp(mockR2);
      await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          key,
          filename: "z.png",
          contentType: "image/png",
          fileSize: 700_000,
          width: 100,
          height: 100,
        }),
      });

      const { getWorkspaceStorageUsage } = await import("../../lib/storage-service");
      const usage = await getWorkspaceStorageUsage(testUser.id);
      expect(usage.canvasUploadBytes).toBe(700_000);
    });
  });
});
