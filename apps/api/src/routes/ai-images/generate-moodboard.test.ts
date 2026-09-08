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

let currentSessionUserId = `generate-moodboard-test-user-${randomUUID()}`;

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

import generateRoute from "./generate";

function createTestApp() {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();
  app.use("*", servicesMiddleware({ aiService, r2Service }));
  app.route("/generate", generateRoute);
  return app;
}

describe("AI Image Generation moodboard context", () => {
  let testUser: { id: string };
  let testProject: { id: string };

  beforeEach(async () => {
    await cleanupDatabase();
    currentSessionUserId = `generate-moodboard-test-user-${randomUUID()}`;
    testUser = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    testProject = await createTestProject(testUser.id);
  });

  it("compiles moodboard context into the queued image task payload", async () => {
    const app = createTestApp();
    const moodboard = await seedTestMoodboard(testUser.id);

    const res = await app.request("/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        prompt: "A perfume bottle",
        model: "nano-banana-2",
        aspectRatio: "1:1",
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
      operation: "generate",
      metadata: {
        moodboard: {
          id: moodboard.id,
          name: "Editorial Glass",
          appliedReferenceImages: ["https://img.berryon.art/mood-reference.png"],
          truncated: false,
        },
      },
      payload: {
        prompt: expect.stringContaining("Moodboard visual direction"),
        referenceImages: ["https://img.berryon.art/mood-reference.png"],
      },
    });
  });
});
