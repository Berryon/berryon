/**
 * Presigned Video Upload Route Tests
 * Tests for POST /api/ai-videos/presign and /api/ai-videos/presign/confirm endpoints.
 */

import type {
  ApiFailure,
  ApiSuccess,
  ConfirmVideoUploadResponse,
  PresignVideoUploadResponse,
} from "@repo/shared";
import { BERRYON_ACCOUNT_LIMITS, MAX_VIDEO_UPLOAD_SIZE, PRESIGN_RATE_LIMIT } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages } from "../../db/schema";
import { resetRateLimitStore } from "../../lib/rate-limit";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, MockR2Service } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";

type PresignResponse = ApiSuccess<PresignVideoUploadResponse> | ApiFailure;
type ConfirmResponse = ApiSuccess<ConfirmVideoUploadResponse> | ApiFailure;
const FREE_WORKSPACE_LIMIT = BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes;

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

function createTestApp(mockR2?: MockR2Service) {
  const { r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ r2Service: mockR2 ?? r2Service }));
  app.route("/presign", presignRoute);
  return { app, r2Service: mockR2 ?? r2Service };
}

function confirmBody(projectId: string, key: string, overrides?: Record<string, unknown>) {
  return JSON.stringify({
    projectId,
    key,
    filename: "clip.mp4",
    contentType: "video/mp4",
    fileSize: 1024,
    width: 100,
    height: 100,
    duration: 1,
    ...overrides,
  });
}

describe("Presigned Video Upload Routes", () => {
  let testUser: { id: string; name: string; email: string; balanceMicroUsd: number };
  let testProject: { id: string; name: string; userId: string };

  beforeEach(async () => {
    resetRateLimitStore();
    testUser = await createTestUser({ id: "test-user-id" });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /presign", () => {
    it("should return presigned URL for a valid mp4 request", async () => {
      const mockR2 = new MockR2Service();
      const { app } = createTestApp(mockR2);

      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          filename: "clip.mp4",
          contentType: "video/mp4",
          fileSize: 5 * 1024 * 1024,
          width: 1920,
          height: 1080,
          duration: 12.3,
        }),
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as PresignResponse;
      expect(json.success).toBe(true);

      if (json.success) {
        expect(json.data.uploadUrl).toBeDefined();
        expect(json.data.cdnUrl).toBeDefined();
        expect(json.data.key).toContain(`projects/${testProject.id}/videos/`);
        expect(json.data.key).toMatch(/\.mp4$/);
        expect(json.data.expiresIn).toBeGreaterThan(0);
      }
    });

    it("should derive .webm extension for video/webm", async () => {
      const { app } = createTestApp();

      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          filename: "clip.webm",
          contentType: "video/webm",
          fileSize: 1024 * 1024,
        }),
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as PresignResponse;
      if (json.success) {
        expect(json.data.key).toMatch(/\.webm$/);
      }
    });

    it("should derive .mov extension for video/quicktime", async () => {
      const { app } = createTestApp();

      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          filename: "clip.mov",
          contentType: "video/quicktime",
          fileSize: 1024 * 1024,
        }),
      });

      expect(res.status).toBe(200);
      const json = (await res.json()) as PresignResponse;
      if (json.success) {
        expect(json.data.key).toMatch(/\.mov$/);
      }
    });

    it("should reject unsupported content type", async () => {
      const { app } = createTestApp();

      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          filename: "clip.avi",
          contentType: "video/x-msvideo",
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
          filename: "huge.mp4",
          contentType: "video/mp4",
          fileSize: MAX_VIDEO_UPLOAD_SIZE + 1000,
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
          filename: "clip.mp4",
          contentType: "video/mp4",
          fileSize: 1024,
        }),
      });

      expect(res.status).toBe(404);
    });

    it("should reject project owned by another user", async () => {
      const otherUser = await createTestUser({ id: "other-user-id" });
      const otherProject = await createTestProject(otherUser.id);

      const { app } = createTestApp();

      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: otherProject.id,
          filename: "clip.mp4",
          contentType: "video/mp4",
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
          filename: "clip.mp4",
          contentType: "video/mp4",
          fileSize: 1024,
        }),
      });

      expect(res.status).toBe(503);
    });

    it("returns 429 after exceeding the per-second burst limit", async () => {
      const { app } = createTestApp();
      const validBody = {
        projectId: testProject.id,
        filename: "clip.mp4",
        contentType: "video/mp4",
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
      if (!json.success) expect(json.error.code).toBe("RATE_LIMITED");
    });

    it("returns 402 INSUFFICIENT_STORAGE when workspace quota would be exceeded", async () => {
      const { incrementCanvasUpload } = await import("../../lib/storage-service");
      await incrementCanvasUpload(testUser.id, FREE_WORKSPACE_LIMIT - 1024);

      const { app } = createTestApp();
      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          filename: "clip.mp4",
          contentType: "video/mp4",
          fileSize: 2048,
        }),
      });

      expect(res.status).toBe(402);
      const json = (await res.json()) as ApiFailure;
      if (!json.success) expect(json.error.code).toBe("INSUFFICIENT_STORAGE");
    });

    it("succeeds when freeing quota first", async () => {
      const { incrementCanvasUpload, decrementCanvasUpload } = await import(
        "../../lib/storage-service"
      );
      await incrementCanvasUpload(testUser.id, FREE_WORKSPACE_LIMIT - 1024);
      await decrementCanvasUpload(testUser.id, FREE_WORKSPACE_LIMIT - 1024);

      const { app } = createTestApp();
      const res = await app.request("/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          filename: "clip.mp4",
          contentType: "video/mp4",
          fileSize: 2048,
        }),
      });
      expect(res.status).toBe(200);
    });
  });

  describe("POST /presign/confirm", () => {
    it("should create a video record with mediaType=video and duration", async () => {
      const mockR2 = new MockR2Service();
      const key = `projects/${testProject.id}/videos/1234567890-abc123.mp4`;
      mockR2.setHeadSize(key, 5 * 1024 * 1024);
      const { app } = createTestApp(mockR2);

      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          key,
          filename: "clip.mp4",
          contentType: "video/mp4",
          fileSize: 5 * 1024 * 1024,
          width: 1920,
          height: 1080,
          duration: 12.3,
        }),
      });

      expect(res.status).toBe(201);
      const json = (await res.json()) as ConfirmResponse;
      expect(json.success).toBe(true);

      if (json.success) {
        expect(json.data.id).toBeDefined();
        expect(json.data.r2Url).toContain(key);
        expect(json.data.width).toBe(1920);
        expect(json.data.height).toBe(1080);
        expect(json.data.fileSize).toBe(5 * 1024 * 1024);
        expect(json.data.mimeType).toBe("video/mp4");
        expect(json.data.originalFileName).toBe("clip.mp4");
        expect(json.data.duration).toBe(12);

        const db = getDb();
        const [record] = await db.select().from(aiImages).where(eq(aiImages.id, json.data.id));

        expect(record).toBeDefined();
        expect(record.source).toBe("upload");
        expect(record.mediaType).toBe("video");
        expect(record.creditsUsed).toBe(0);
        expect(record.status).toBe("completed");
        expect(record.duration).toBe(12);
      }
    });

    it("should reject key under images/ prefix", async () => {
      const { app } = createTestApp();
      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: confirmBody(testProject.id, `projects/${testProject.id}/images/123.mp4`),
      });
      expect(res.status).toBe(403);
    });

    it("should reject key not matching project", async () => {
      const { app } = createTestApp();
      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: confirmBody(testProject.id, "projects/other-project/videos/123.mp4"),
      });
      expect(res.status).toBe(403);
    });

    it.each([
      "projects/{project}/videos/../images/image.png",
      "projects/{project}/videos/../../projects/{project}/images/image.png",
      "projects/{project}/videos/./upload.mp4",
      "projects/{project}/videos/upload//clip.mp4",
      "projects/{project}/videos/..\\images\\image.png",
    ])("rejects unsafe upload key %s without inspecting storage", async (template) => {
      const mockR2 = new MockR2Service();
      const head = vi.spyOn(mockR2, "headObject").mockImplementation(async () => {
        throw Object.assign(new Error("UnknownError"), { $metadata: { httpStatusCode: 403 } });
      });
      const { app } = createTestApp(mockR2);
      const key = template.replace("{project}", testProject.id);
      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: confirmBody(testProject.id, key),
      });
      expect(res.status).toBe(403);
      expect(head).not.toHaveBeenCalled();
      const rows = await getDb().select().from(aiImages).where(eq(aiImages.r2Key, key));
      expect(rows).toHaveLength(0);
    });

    it("should reject non-existent project", async () => {
      const fakeProjectId = "00000000-0000-0000-0000-000000000000";
      const { app } = createTestApp();
      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: confirmBody(fakeProjectId, `projects/${fakeProjectId}/videos/123.mp4`),
      });
      expect(res.status).toBe(404);
    });

    it("should reject project owned by another user", async () => {
      const otherUser = await createTestUser({ id: "other-user-confirm-video-id" });
      const otherProject = await createTestProject(otherUser.id);
      const { app } = createTestApp();
      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: confirmBody(otherProject.id, `projects/${otherProject.id}/videos/123.mp4`),
      });
      expect(res.status).toBe(403);
    });

    it("rejects and DELETEs when HEAD reports a larger object than declared", async () => {
      const mockR2 = new MockR2Service();
      const key = `projects/${testProject.id}/videos/x.mp4`;
      mockR2.setHeadSize(key, 50 * 1024 * 1024);
      const deleteSpy = vi.spyOn(mockR2, "delete");

      const { app } = createTestApp(mockR2);

      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          key,
          filename: "x.mp4",
          contentType: "video/mp4",
          fileSize: 1024 * 1024,
          width: 100,
          height: 100,
          duration: 5,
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

    it("accepts when HEAD reports a smaller object (partial upload), records actual size", async () => {
      const mockR2 = new MockR2Service();
      const key = `projects/${testProject.id}/videos/y.mp4`;
      mockR2.setHeadSize(key, 500_000);

      const { app } = createTestApp(mockR2);

      const res = await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          key,
          filename: "y.mp4",
          contentType: "video/mp4",
          fileSize: 1024 * 1024,
          width: 100,
          height: 100,
          duration: 5,
        }),
      });

      expect(res.status).toBe(201);
      const db = getDb();
      const [row] = await db.select().from(aiImages).where(eq(aiImages.r2Key, key));
      expect(row.fileSize).toBe(500_000);
    });

    it("increments workspace storage by actual canvas upload size on successful confirm", async () => {
      const mockR2 = new MockR2Service();
      const key = `projects/${testProject.id}/videos/z.mp4`;
      mockR2.setHeadSize(key, 700_000);

      const { app } = createTestApp(mockR2);
      await app.request("/presign/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          key,
          filename: "z.mp4",
          contentType: "video/mp4",
          fileSize: 700_000,
          width: 100,
          height: 100,
          duration: 5,
        }),
      });

      const { getWorkspaceStorageUsage } = await import("../../lib/storage-service");
      const usage = await getWorkspaceStorageUsage(testUser.id);
      expect(usage.canvasUploadBytes).toBe(700_000);
    });
  });
});
