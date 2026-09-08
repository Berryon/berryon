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
import { createMockServices } from "../../test/mocks";
import { seedTestMoodboard } from "../../test/moodboard-fixtures";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `video-moodboard-test-user-${randomUUID()}`;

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

function createTestApp() {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/video", videoRoute);
  return app;
}

describe("AI Video Generation moodboard context", () => {
  let testUser: { id: string };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    currentSessionUserId = `video-moodboard-test-user-${randomUUID()}`;
    testUser = await createTestUser({
      id: currentSessionUserId,
      credits: 1000,
      planTier: "pro",
      subscriptionStatus: "active",
    });
    testProject = await createTestProject(testUser.id);
  });

  it("compiles moodboard context into a tagged queued video task payload", async () => {
    const app = createTestApp();
    const moodboard = await seedTestMoodboard(testUser.id, {
      name: "Warm Motion",
      styleSummary: "Warm handheld movement, film grain, soft backlight.",
      title: "Motion mood reference",
      url: "https://img.berryon.art/motion-mood-reference.png",
    });

    const res = await app.request("/video", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        prompt: "A slow camera push-in",
        model: "happy-horse",
        aspectRatio: "16:9",
        duration: 5,
        moodboardId: moodboard.id,
      }),
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    const db = getDb();
    const [task] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, json.data.task.id));

    expect(task.requestPayload).toMatchObject({
      operation: "video_generate",
      metadata: {
        moodboard: {
          id: moodboard.id,
          name: "Warm Motion",
          appliedReferenceImages: ["https://img.berryon.art/motion-mood-reference.png"],
          truncated: false,
        },
      },
      payload: {
        prompt: expect.stringContaining("Moodboard visual direction"),
        referenceImages: ["https://img.berryon.art/motion-mood-reference.png"],
      },
    });
  });
});
