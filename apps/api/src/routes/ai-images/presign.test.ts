import sharp from "sharp";
import { mediaUploads } from "../../db/schema";

/**
 * Presigned Upload URL Route Tests
 * Tests for POST /api/ai-images/presign and /api/ai-images/presign/confirm endpoints
 */

import type { ApiFailure, ApiSuccess, PresignUploadResponse } from "@repo/shared";
import {
  BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES,
  MAX_UPLOAD_SIZE,
  PRESIGN_RATE_LIMIT,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages } from "../../db/schema";
import { resetRateLimitStore } from "../../lib/rate-limit";
import { incrementCanvasUpload } from "../../lib/storage-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, MockR2Service } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

type PresignResponse = ApiSuccess<PresignUploadResponse> | ApiFailure;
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
    async function preparedUpload(purpose: "canvas" | "mask" = "canvas") {
      const { app, r2Service } = createTestApp();
      const bytes = await sharp({
        create: { width: 16, height: 8, channels: 3, background: "red" },
      })
        .png()
        .toBuffer();
      const input = {
        projectId: testProject.id,
        purpose,
        filename: "test.png",
        contentType: "image/png",
        fileSize: bytes.length,
      };
      const presigned: any = await (
        await app.request("/presign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        })
      ).json();
      const [receipt] = await getDb()
        .select()
        .from(mediaUploads)
        .where(eq(mediaUploads.r2Key, presigned.data.key));
      r2Service.setObject(receipt!.stagingKey, bytes);
      const confirm = () =>
        app.request("/presign/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...input, key: receipt!.r2Key, width: 9999, height: 9999 }),
        });
      return { confirm, receipt: receipt!, r2Service, bytes };
    }
    it("uses measured dimensions, confirms twice without double counting", async () => {
      const f = await preparedUpload();
      const response = await f.confirm();
      expect(response.status).toBe(201);
      const first: any = await response.json();
      expect(first.data).toMatchObject({ width: 16, height: 8, fileSize: f.bytes.length });
      expect(await (await f.confirm()).json()).toEqual(first);
      const images = await getDb().select().from(aiImages).where(eq(aiImages.userId, testUser.id));
      expect(images).toHaveLength(1);
    });
    it("keeps masks out of the canvas image gallery", async () => {
      const f = await preparedUpload("mask");
      expect((await f.confirm()).status).toBe(201);
      expect(
        await getDb().select().from(aiImages).where(eq(aiImages.userId, testUser.id)),
      ).toHaveLength(0);
    });
    it("rechecks quota at confirmation", async () => {
      const f = await preparedUpload();
      await incrementCanvasUpload(testUser.id, FREE_WORKSPACE_LIMIT);
      expect((await f.confirm()).status).toBe(402);
      expect(
        await getDb().select().from(aiImages).where(eq(aiImages.userId, testUser.id)),
      ).toHaveLength(0);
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
  });
});
