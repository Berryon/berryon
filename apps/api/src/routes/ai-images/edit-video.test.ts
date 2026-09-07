// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));
/**
 * AI Video Edit Route Tests
 * Tests for POST /api/ai-images/edit-video enqueue behavior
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

let currentSessionUserId = `edit-video-test-user-${randomUUID()}`;

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => ({
    user: {
      id: currentSessionUserId,
      name: "Test User",
      email: `${currentSessionUserId}@example.com`,
    },
    session: {
      id: `test-session-${currentSessionUserId}`,
    },
  })),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

import editVideoRoute from "./edit-video";

const TODAY_LOCAL = new Date().toISOString().slice(0, 10);
const CURRENT_MONTH_START = `${TODAY_LOCAL.slice(0, 7)}-01`;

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
  app.route("/edit-video", editVideoRoute);

  return {
    app,
    aiService: overrides?.aiService ?? aiService,
    r2Service: overrides?.r2Service ?? r2Service,
  };
}

describe("AI Video Edit Route", () => {
  let testUser: { id: string; credits: number };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    currentSessionUserId = `edit-video-test-user-${randomUUID()}`;
    testUser = await createTestUser({
      id: currentSessionUserId,
      credits: 1000,
      dailyGrantedAt: TODAY_LOCAL,
      planTier: "pro",
      subscriptionStatus: "active",
      subscriptionGrantedAt: CURRENT_MONTH_START,
    });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /edit-video", () => {
    it("queues a Happy Horse video edit task and reserves 1080p credits", async () => {
      const { app, aiService, r2Service } = createTestApp();

      const res = await app.request("/edit-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "make the camera move through rain",
          videoUrl: "https://img.berryon.art/projects/test/videos/source.mp4",
          inputDuration: 5,
          inputWidth: 1280,
          inputHeight: 720,
          referenceImages: ["https://example.com/style.png"],
          resolution: "1080p",
          model: "happy-horse",
        }),
      });

      expect(res.status).toBe(201);

      const json: any = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.task).toMatchObject({
        projectId: testProject.id,
        userId: testUser.id,
        type: "video_edit",
        status: "queued",
        provider: "apimart",
        providerModel: "happy-horse",
        creditsReserved: 374,
        creditsReservationStatus: "reserved",
        results: null,
      });

      expect(aiService.getEditVideoCalls()).toHaveLength(0);
      expect(r2Service.getUploadCalls()).toHaveLength(0);

      const db = getDb();
      const [task] = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, json.data.task.id));
      expect(task.requestPayload).toMatchObject({
        projectId: testProject.id,
        prompt: "make the camera move through rain",
        videoUrl: "https://img.berryon.art/projects/test/videos/source.mp4",
        inputDuration: 5,
        inputWidth: 1280,
        inputHeight: 720,
        referenceImages: ["https://example.com/style.png"],
        resolution: "1080p",
        model: "happy-horse",
      });

      const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
      expect(updatedUser.credits).toBe(626);

      const records = await db
        .select()
        .from(creditRecords)
        .where(eq(creditRecords.userId, testUser.id));
      expect(records).toHaveLength(1);
      expect(records[0].amount).toBe(-374);
      expect(records[0].type).toBe("video");
    });

    it("rejects unsupported Happy Horse video edit resolution", async () => {
      const { app } = createTestApp();

      const res = await app.request("/edit-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "make the camera move through rain",
          videoUrl: "https://img.berryon.art/projects/test/videos/source.mp4",
          inputDuration: 5,
          inputWidth: 1280,
          inputHeight: 720,
          referenceImages: ["https://example.com/style.png"],
          resolution: "480p",
          model: "happy-horse",
        }),
      });

      expect(res.status).toBe(400);
      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.message).toBe("Model Happy Horse does not support resolution 480p");
    });

    it("rejects video edits longer than sixty seconds", async () => {
      const { app } = createTestApp();

      const res = await app.request("/edit-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          prompt: "make this too long",
          videoUrl: "https://img.berryon.art/projects/test/videos/source.mp4",
          inputDuration: 61,
          inputWidth: 1280,
          inputHeight: 720,
          resolution: "1080p",
          model: "happy-horse",
        }),
      });

      expect(res.status).toBe(400);

      const json: any = await res.json();
      expect(json.success).toBe(false);

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, testUser.id));
      expect(tasks).toHaveLength(0);
    });
  });
});
