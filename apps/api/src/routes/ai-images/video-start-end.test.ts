// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { generationTasks } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, type MockR2Service } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `video-start-end-test-user-${randomUUID()}`;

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

import videoRoute from "./video";

const TODAY_LOCAL = new Date().toISOString().slice(0, 10);
const CURRENT_MONTH_START = `${TODAY_LOCAL.slice(0, 7)}-01`;

function createTestApp(overrides?: { r2Service?: MockR2Service }) {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();

  app.use(
    "*",
    servicesMiddleware({
      aiService,
      r2Service: overrides?.r2Service ?? r2Service,
    }),
  );
  app.route("/video", videoRoute);

  return { app };
}

describe("AI Video start/end frame route", () => {
  let testUser: { id: string; credits: number };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    currentSessionUserId = `video-start-end-test-user-${randomUUID()}`;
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

  it("queues Seedance 2.0 start/end frame generation", async () => {
    const { app } = createTestApp();

    const res = await app.request("/video", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        prompt: "transition between these two frames",
        model: "seedance-2.0",
        videoInputMode: "start-end",
        startImage: "https://example.com/start.png",
        endImage: "https://example.com/end.png",
        aspectRatio: "16:9",
        duration: 5,
        resolution: "720p",
      }),
    });

    expect(res.status).toBe(201);

    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.task).toMatchObject({
      provider: "apimart",
      providerModel: "seedance-2.0",
      creditsReserved: 204,
    });

    const db = getDb();
    const [task] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, json.data.task.id));
    expect(task.requestPayload).toMatchObject({
      videoInputMode: "start-end",
      startImage: "https://example.com/start.png",
      endImage: "https://example.com/end.png",
    });
  });

  it("rejects start/end frame mode for models without support", async () => {
    const { app } = createTestApp();

    const res = await app.request("/video", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        prompt: "transition between frames",
        model: "happy-horse",
        videoInputMode: "start-end",
        startImage: "https://example.com/start.png",
        endImage: "https://example.com/end.png",
        aspectRatio: "16:9",
        duration: 5,
        resolution: "720p",
      }),
    });

    expect(res.status).toBe(400);
    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.message).toContain("does not support start/end frame generation");
  });
});
