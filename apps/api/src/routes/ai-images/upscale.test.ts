/**
 * AI Image Upscale Route Tests
 * Tests for POST /api/ai-images/upscale endpoint
 */

import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages, aiUsageHistory, user } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { MockGeminiAIService, type MockR2Service, createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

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
import upscaleRoute from "./upscale";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyJson = any;

function createTestApp(overrides?: {
  geminiService?: MockGeminiAIService;
  r2Service?: MockR2Service;
}) {
  const { geminiService, r2Service } = createMockServices();
  const app = new Hono();

  app.use(
    "*",
    servicesMiddleware({
      geminiService: overrides?.geminiService ?? geminiService,
      r2Service: overrides?.r2Service ?? r2Service,
    }),
  );
  app.route("/upscale", upscaleRoute);

  return {
    app,
    geminiService: overrides?.geminiService ?? geminiService,
    r2Service: overrides?.r2Service ?? r2Service,
  };
}

describe("AI Image Upscale Route", () => {
  let testUser: { id: string; credits: number };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    testUser = await createTestUser({ id: "test-user-id", credits: 1000 });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /upscale", () => {
    it("should upscale an image successfully", async () => {
      const { app, geminiService } = createTestApp();

      const res = await app.request("/upscale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ",
        }),
      });

      expect(res.status).toBe(201);
      const json: AnyJson = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.image).toBeDefined();
      expect(json.data.creditsUsed).toBe(30);
      expect(json.data.creditsRemaining).toBe(970);

      // Verify upscale was called
      expect(geminiService.getUpscaleCalls()).toHaveLength(1);
      expect(geminiService.getUpscaleCalls()[0].upscaleFactor).toBe("x2");
    });

    it("should deduct credits from user", async () => {
      const { app } = createTestApp();

      await app.request("/upscale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ",
        }),
      });

      const db = getDb();
      const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updatedUser.credits).toBe(970); // 1000 - 30
    });

    it("should save image record and usage history to database", async () => {
      const { app } = createTestApp();

      const res = await app.request("/upscale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ",
        }),
      });

      expect(res.status).toBe(201);
      const json: AnyJson = await res.json();
      const imageId = json.data.image.id;

      const db = getDb();

      // Verify image record
      const records = await db.select().from(aiImages).where(eq(aiImages.id, imageId));
      expect(records).toHaveLength(1);
      expect(records[0].model).toBe("imagen-4.0-upscale-preview");
      expect(records[0].status).toBe("completed");

      // Verify usage history
      const history = await db
        .select()
        .from(aiUsageHistory)
        .where(eq(aiUsageHistory.userId, testUser.id));
      expect(history).toHaveLength(1);
      expect(history[0].operation).toBe("upscale");
      expect(history[0].success).toBe(true);
      expect(history[0].creditsCharged).toBe(30);
    });

    it("should reject when insufficient credits", async () => {
      await cleanupDatabase();
      const poorUser = await createTestUser({ id: "test-user-id", credits: 10 });
      const project = await createTestProject(poorUser.id);

      const { app } = createTestApp();

      const res = await app.request("/upscale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          imageData: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ",
        }),
      });

      expect(res.status).toBe(402);
      const json: AnyJson = await res.json();
      expect(json.success).toBe(false);
    });

    it("should return 503 when AI service is not configured", async () => {
      const geminiService = new MockGeminiAIService();
      geminiService.setConfigured(false);
      const { app } = createTestApp({ geminiService });

      const res = await app.request("/upscale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ",
        }),
      });

      expect(res.status).toBe(503);
    });

    it("should handle upscale failure gracefully", async () => {
      const { geminiService } = createMockServices();
      geminiService.setFailure(true, "Upscale model overloaded");
      const { app } = createTestApp({ geminiService });

      const res = await app.request("/upscale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ",
        }),
      });

      expect(res.status).toBe(500);
      const json: AnyJson = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.message).toBe("Upscale model overloaded");
    });

    it("should handle R2 upload failure gracefully", async () => {
      const { r2Service } = createMockServices();
      r2Service.setFailure(true, "R2 connection failed");
      const { app } = createTestApp({ r2Service });

      const res = await app.request("/upscale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ",
        }),
      });

      expect(res.status).toBe(500);
      const json: AnyJson = await res.json();
      expect(json.success).toBe(false);
    });
  });
});
