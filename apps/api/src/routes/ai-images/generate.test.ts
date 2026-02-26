/**
 * AI Image Generation Route Tests
 * Tests for POST /api/ai-images/generate endpoint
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
import generateRoute from "./generate";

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
  app.route("/generate", generateRoute);

  return {
    app,
    geminiService: overrides?.geminiService ?? geminiService,
    r2Service: overrides?.r2Service ?? r2Service,
  };
}

describe("AI Image Generation Route", () => {
  let testUser: { id: string; credits: number };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    testUser = await createTestUser({ id: "test-user-id", credits: 1000 });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /generate", () => {
    it("should generate a single image successfully", async () => {
      const { app, geminiService } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "a cute cat",
          model: "gemini-2.5-flash-image",
          aspectRatio: "1:1",
        }),
      });

      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.image).toBeDefined();
      expect(json.data.image.prompt).toBe("a cute cat");
      expect(json.data.image.model).toBe("gemini-2.5-flash-image");
      expect(json.data.image.status).toBe("completed");
      expect(json.data.creditsUsed).toBe(50);
      expect(json.data.creditsRemaining).toBe(950);

      // Verify gemini was called
      expect(geminiService.getGenerateCalls()).toHaveLength(1);
    });

    it("should generate multiple images", async () => {
      const { app } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "a beautiful sunset",
          model: "gemini-2.5-flash-image",
          aspectRatio: "16:9",
          numberOfImages: 2,
        }),
      });

      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.images).toHaveLength(2);
      expect(json.data.creditsUsed).toBe(100); // 50 * 2
    });

    it("should deduct credits from user", async () => {
      const { app } = createTestApp();

      await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "a dog",
          model: "gemini-2.5-flash-image",
        }),
      });

      // Check user credits were deducted
      const db = getDb();
      const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updatedUser.credits).toBe(950); // 1000 - 50
    });

    it("should save image record to database", async () => {
      const { app } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "a mountain landscape",
          model: "gemini-2.5-flash-image",
          aspectRatio: "16:9",
        }),
      });

      expect(res.status).toBe(201);
      const json = await res.json();
      const imageId = json.data.image.id;

      // Verify DB record
      const db = getDb();
      const records = await db.select().from(aiImages).where(eq(aiImages.id, imageId));
      expect(records).toHaveLength(1);
      expect(records[0].prompt).toBe("a mountain landscape");
      expect(records[0].status).toBe("completed");
    });

    it("should save usage history to database", async () => {
      const { app } = createTestApp();

      await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "test prompt",
          model: "gemini-2.5-flash-image",
        }),
      });

      const db = getDb();
      const history = await db
        .select()
        .from(aiUsageHistory)
        .where(eq(aiUsageHistory.userId, testUser.id));
      expect(history).toHaveLength(1);
      expect(history[0].operation).toBe("text-to-image");
      expect(history[0].success).toBe(true);
      expect(history[0].creditsCharged).toBe(50);
    });

    it("should reject when insufficient credits", async () => {
      // Create user with only 10 credits
      await cleanupDatabase();
      const poorUser = await createTestUser({ id: "test-user-id", credits: 10 });
      const project = await createTestProject(poorUser.id);

      const { app } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          prompt: "expensive image",
          model: "gemini-2.5-flash-image",
        }),
      });

      expect(res.status).toBe(402);
      const json = await res.json();
      expect(json.success).toBe(false);
    });

    it("should return 503 when AI service is not configured", async () => {
      const geminiService = new MockGeminiAIService();
      geminiService.setConfigured(false);
      const { app } = createTestApp({ geminiService });

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "anything",
          model: "gemini-2.5-flash-image",
        }),
      });

      expect(res.status).toBe(503);
    });

    it("should handle AI generation failure gracefully", async () => {
      const { geminiService } = createMockServices();
      geminiService.setFailure(true, "Model overloaded");
      const { app } = createTestApp({ geminiService });

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "failing prompt",
          model: "gemini-2.5-flash-image",
        }),
      });

      expect(res.status).toBe(500);
      const json = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.message).toBe("Model overloaded");
    });

    it("should handle R2 upload failure gracefully", async () => {
      const { r2Service } = createMockServices();
      r2Service.setFailure(true, "R2 connection failed");
      const { app } = createTestApp({ r2Service });

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "upload will fail",
          model: "gemini-2.5-flash-image",
        }),
      });

      expect(res.status).toBe(500);
      const json = await res.json();
      expect(json.success).toBe(false);
    });

    it("should pass reference images to AI service for image-to-image", async () => {
      const { app, geminiService } = createTestApp();

      const res = await app.request("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "make it more colorful",
          model: "gemini-2.5-flash-image",
          referenceImages: ["data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ"],
        }),
      });

      expect(res.status).toBe(201);

      const calls = geminiService.getGenerateCalls();
      expect(calls).toHaveLength(1);
      expect(calls[0].referenceImages).toHaveLength(1);
    });
  });
});
