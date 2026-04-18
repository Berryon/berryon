/**
 * AI Image Background Removal Route Tests
 * Tests for POST /api/ai-images/remove-background
 */

import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages, aiUsageHistory, user } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { MockGeminiAIService, type MockR2Service, createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({
    user: {
      id: "test-user-id",
      name: "Test User",
      email: "test@example.com",
    },
    session: { id: "test-session-id" },
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

import removeBackgroundRoute from "./remove-background";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyJson = any;

function createTestApp(overrides?: {
  aiService?: MockGeminiAIService;
  r2Service?: MockR2Service;
}) {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use(
    "*",
    servicesMiddleware({
      aiService: overrides?.aiService ?? aiService,
      r2Service: overrides?.r2Service ?? r2Service,
    }),
  );
  app.route("/remove-background", removeBackgroundRoute);
  return {
    app,
    aiService: overrides?.aiService ?? aiService,
    r2Service: overrides?.r2Service ?? r2Service,
  };
}

describe("AI Image Background Removal Route", () => {
  let testUser: { id: string; credits: number };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    testUser = await createTestUser({ id: "test-user-id", credits: 1000 });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /remove-background", () => {
    it("should remove background successfully and charge 2 credits", async () => {
      const { app, aiService, r2Service } = createTestApp();

      const res = await app.request("/remove-background", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "https://example.com/cat.png",
        }),
      });

      expect(res.status).toBe(201);
      const body = (await res.json()) as AnyJson;
      expect(body.success).toBe(true);
      expect(body.data.creditsUsed).toBe(2);
      expect(body.data.creditsRemaining).toBe(998);
      expect(body.data.image.mimeType).toBe("image/png");

      // Provider was called with the source image
      expect(aiService.getRemoveBackgroundCalls()).toHaveLength(1);
      expect(aiService.getRemoveBackgroundCalls()[0].imageData).toBe(
        "https://example.com/cat.png",
      );

      // R2 upload preserves PNG — protects alpha channel from WebP/JPEG re-encoding regressions
      const uploadCalls = r2Service.getUploadCalls();
      expect(uploadCalls).toHaveLength(1);
      expect(uploadCalls[0].contentType).toBe("image/png");

      // DB rows exist
      const db = getDb();
      const images = await db
        .select()
        .from(aiImages)
        .where(eq(aiImages.projectId, testProject.id));
      expect(images).toHaveLength(1);
      expect(images[0].model).toBe("bria-rmbg-2.0");
      expect(images[0].creditsUsed).toBe(2);

      const history = await db
        .select()
        .from(aiUsageHistory)
        .where(eq(aiUsageHistory.userId, testUser.id));
      expect(history).toHaveLength(1);
      expect(history[0].operation).toBe("remove-background");
      expect(history[0].success).toBe(true);
      expect(history[0].provider).toBe("fal");

      // User balance was deducted
      const [u] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(u.credits).toBe(998);
    });

    it("should return 402 when user has insufficient credits", async () => {
      const db = getDb();
      await db.update(user).set({ credits: 1 }).where(eq(user.id, testUser.id));

      const { app } = createTestApp();
      const res = await app.request("/remove-background", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "https://example.com/cat.png",
        }),
      });

      expect(res.status).toBe(402);
      const body = (await res.json()) as AnyJson;
      expect(body.error.code).toBe("INSUFFICIENT_CREDITS");

      // No image or usage-history row inserted
      const images = await db.select().from(aiImages);
      expect(images).toHaveLength(0);

      // User balance unchanged
      const [u] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(u.credits).toBe(1);
    });

    it("should return 500 and NOT charge credits when the provider fails", async () => {
      const { aiService, r2Service } = createMockServices();
      aiService.setFailure(true, "fal timeout");
      const { app } = createTestApp({ aiService, r2Service });

      const res = await app.request("/remove-background", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "https://example.com/cat.png",
        }),
      });

      expect(res.status).toBe(500);

      const db = getDb();
      const [u] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(u.credits).toBe(1000); // untouched

      const history = await db
        .select()
        .from(aiUsageHistory)
        .where(eq(aiUsageHistory.userId, testUser.id));
      expect(history).toHaveLength(1);
      expect(history[0].success).toBe(false);
      expect(history[0].operation).toBe("remove-background");
    });

    it("should return 403 when project belongs to another user", async () => {
      const other = await createTestUser({ id: "other-user-id", credits: 1000 });
      const otherProject = await createTestProject(other.id);

      const { app } = createTestApp();
      const res = await app.request("/remove-background", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: otherProject.id,
          imageData: "https://example.com/cat.png",
        }),
      });

      expect(res.status).toBe(403);
    });

    it("should return 503 when AI service is not configured", async () => {
      const { aiService, r2Service } = createMockServices();
      aiService.setConfigured(false);
      const { app } = createTestApp({ aiService, r2Service });

      const res = await app.request("/remove-background", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "https://example.com/cat.png",
        }),
      });

      expect(res.status).toBe(503);

      const db = getDb();
      const [u] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(u.credits).toBe(1000); // untouched
    });

    it("should return 500 and NOT charge credits when R2 upload fails", async () => {
      const { aiService, r2Service } = createMockServices();
      r2Service.setFailure(true, "R2 connection failed");
      const { app } = createTestApp({ aiService, r2Service });

      const res = await app.request("/remove-background", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "https://example.com/cat.png",
        }),
      });

      expect(res.status).toBe(500);

      const db = getDb();
      const [u] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(u.credits).toBe(1000); // untouched — R2 failed before credit deduction

      const history = await db
        .select()
        .from(aiUsageHistory)
        .where(eq(aiUsageHistory.userId, testUser.id));
      expect(history).toHaveLength(1);
      expect(history[0].success).toBe(false);
      expect(history[0].operation).toBe("remove-background");
    });
  });
});
