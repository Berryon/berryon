// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));
/**
 * AI Image Upscale Route Tests
 * POST /api/ai-images/upscale now enqueues a task — so the assertions mirror
 * the generate route: queued task, reserved credits, no immediate image.
 */

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { creditRecords, generationTasks, user } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { type MockAIService, type MockR2Service, createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `upscale-test-user-${randomUUID()}`;

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => ({
    user: {
      id: currentSessionUserId,
      name: "Test User",
      email: `${currentSessionUserId}@example.com`,
    },
    session: { id: `test-session-${currentSessionUserId}` },
  })),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

import upscaleRoute from "./upscale";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyJson = any;

function createTestApp(overrides?: {
  aiService?: MockAIService;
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
  app.route("/upscale", upscaleRoute);

  return {
    app,
    aiService: overrides?.aiService ?? aiService,
    r2Service: overrides?.r2Service ?? r2Service,
  };
}

describe("AI Image Upscale Route", () => {
  let testUser: { id: string; credits: number };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    currentSessionUserId = `upscale-test-user-${randomUUID()}`;
    testUser = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /upscale", () => {
    it("enqueues an upscale task instead of returning an image directly", async () => {
      const { app, aiService, r2Service } = createTestApp();

      const res = await app.request("/upscale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          // 1x1 PNG — valid base64 data URL for the probe step.
          imageData: "https://img.berryon.art/fixture.png",
          upscaleFactor: "x2",
        }),
      });

      expect(res.status).toBe(201);

      const json: AnyJson = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.task).toMatchObject({
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "queued",
        provider: "fal",
        providerModel: "fal-ai/seedvr/upscale/image",
        creditsReservationStatus: "reserved",
        results: null,
      });

      // Route should NOT call provider/R2 synchronously — the worker does that.
      expect(aiService.getUpscaleCalls()).toHaveLength(0);
      expect(r2Service.getUploadCalls()).toHaveLength(0);

      // Task row persisted with tagged payload.
      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, json.data.task.id));
      expect(tasks).toHaveLength(1);
      expect(tasks[0].status).toBe("queued");
      expect(tasks[0].requestPayload).toMatchObject({
        operation: "upscale",
        payload: { upscaleFactor: "x2" },
      });
    });

    it("reserves the minimum upscale credit floor on the submitted task", async () => {
      const { app } = createTestApp();

      const res = await app.request("/upscale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "https://img.berryon.art/fixture.png",
          upscaleFactor: "x2",
        }),
      });

      expect(res.status).toBe(201);

      const json: AnyJson = await res.json();
      // 1x1 PNG → x2 → 4 output pixels ≈ 0 MP → quoteUpscaleCredits floor = 5.
      expect(json.data.task.creditsReserved).toBe(5);
      expect(json.data.task.creditsReservationStatus).toBe("reserved");
    });

    it("returns 503 when AI service is not configured", async () => {
      const aiService = new (await import("../../test/mocks")).MockAIService();
      aiService.setConfigured(false);
      const { app } = createTestApp({ aiService });

      const res = await app.request("/upscale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "https://img.berryon.art/fixture.png",
          upscaleFactor: "x2",
        }),
      });

      expect(res.status).toBe(503);
    });
  });
});
