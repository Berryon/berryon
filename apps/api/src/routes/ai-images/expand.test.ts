// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));
/**
 * AI Image Expand Route Tests
 * POST /api/ai-images/expand enqueues an expand task and leaves provider work
 * to the generation worker.
 */

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { generationTasks } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { type MockAIService, type MockR2Service, createMockServices } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `expand-test-user-${randomUUID()}`;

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

import expandRoute from "./expand";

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
  app.route("/expand", expandRoute);
  return {
    app,
    aiService: overrides?.aiService ?? aiService,
    r2Service: overrides?.r2Service ?? r2Service,
  };
}

describe("AI Image Expand Route", () => {
  let testUser: { id: string; credits: number };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    currentSessionUserId = `expand-test-user-${randomUUID()}`;
    testUser = await createTestUser({
      id: currentSessionUserId,
      credits: 1000,
      planTier: "pro",
      subscriptionStatus: "active",
    });
    testProject = await createTestProject(testUser.id);
  });

  it("enqueues an expand task instead of calling the provider synchronously", async () => {
    const { app, aiService, r2Service } = createTestApp();

    const res = await app.request("/expand", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        imageData: "https://example.com/source.png",
        sourceWidth: 1024,
        sourceHeight: 768,
        targetWidth: 1365,
        targetHeight: 768,
        offsetX: 170,
        offsetY: 0,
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
      providerModel: "fal-ai/flux-2-pro/outpaint",
      creditsReserved: 4,
      creditsReservationStatus: "reserved",
      results: null,
    });
    expect(aiService.getExpandCalls()).toHaveLength(0);
    expect(r2Service.getUploadCalls()).toHaveLength(0);

    const db = getDb();
    const tasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, json.data.task.id));
    expect(tasks).toHaveLength(1);
    expect(tasks[0].requestPayload).toMatchObject({
      operation: "expand",
      payload: {
        projectId: testProject.id,
        sourceWidth: 1024,
        sourceHeight: 768,
        targetWidth: 1365,
        targetHeight: 768,
        offsetX: 170,
        offsetY: 0,
      },
    });
  });

  it("rejects geometry where the source does not fit inside the target", async () => {
    const { app } = createTestApp();

    const res = await app.request("/expand", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        imageData: "https://example.com/source.png",
        sourceWidth: 1024,
        sourceHeight: 768,
        targetWidth: 900,
        targetHeight: 768,
        offsetX: 0,
        offsetY: 0,
      }),
    });

    expect(res.status).toBe(400);
  });

  it("returns 503 when AI service is not configured", async () => {
    const { aiService, r2Service } = createMockServices();
    aiService.setConfigured(false);
    const { app } = createTestApp({ aiService, r2Service });

    const res = await app.request("/expand", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        imageData: "https://example.com/source.png",
        sourceWidth: 1024,
        sourceHeight: 768,
        targetWidth: 1365,
        targetHeight: 768,
        offsetX: 170,
        offsetY: 0,
      }),
    });

    expect(res.status).toBe(503);
  });
});
