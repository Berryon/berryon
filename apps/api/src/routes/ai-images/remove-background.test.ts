// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));
/**
 * AI Image Background Removal Route Tests
 * POST /api/ai-images/remove-background now enqueues a task.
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

let currentSessionUserId = `bg-remove-test-user-${randomUUID()}`;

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

import removeBackgroundRoute from "./remove-background";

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
    currentSessionUserId = `bg-remove-test-user-${randomUUID()}`;
    testUser = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    testProject = await createTestProject(testUser.id);
  });

  describe("POST /remove-background", () => {
    it("enqueues a bg-remove task instead of returning an image directly", async () => {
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
      const json: AnyJson = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.task).toMatchObject({
        projectId: testProject.id,
        userId: testUser.id,
        type: "image_generate",
        status: "queued",
        provider: "fal",
        providerModel: "bria-rmbg-2.0",
        creditsReserved: 4,
        creditsReservationStatus: "reserved",
        results: null,
      });

      // Route must NOT call provider/R2 synchronously.
      expect(aiService.getRemoveBackgroundCalls()).toHaveLength(0);
      expect(r2Service.getUploadCalls()).toHaveLength(0);

      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, json.data.task.id));
      expect(tasks).toHaveLength(1);
      expect(tasks[0].requestPayload).toMatchObject({
        operation: "bg_remove",
        payload: { projectId: testProject.id },
      });
    });

    it("reserves 4 credits when the bg-remove task is submitted", async () => {
      const { app } = createTestApp();

      const res = await app.request("/remove-background", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: testProject.id,
          imageData: "https://example.com/cat.png",
        }),
      });

      expect(res.status).toBe(201);
      const json: AnyJson = await res.json();
      expect(json.data.task.creditsReserved).toBe(4);
      expect(json.data.task.creditsReservationStatus).toBe("reserved");
    });

    it("returns 403 when project belongs to another user", async () => {
      const other = await createTestUser({
        id: `other-user-${randomUUID()}`,
        credits: 1000,
      });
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

    it("returns 503 when AI service is not configured", async () => {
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
    });
  });
});
