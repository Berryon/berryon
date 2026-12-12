/**
 * AI Image Vectorization Route Tests
 */

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages, balanceLedger, generationTasks, user } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, type MockAIService, type MockR2Service } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId = `vectorize-test-user-${randomUUID()}`;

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

import vectorizeRoute from "./vectorize";

function createTestApp(overrides?: { aiService?: MockAIService; r2Service?: MockR2Service }) {
  const { aiService, r2Service } = createMockServices();
  const app = new Hono();

  app.use(
    "*",
    servicesMiddleware({
      aiService: overrides?.aiService ?? aiService,
      r2Service: overrides?.r2Service ?? r2Service,
    }),
  );
  app.route("/vectorize", vectorizeRoute);

  return {
    app,
    aiService: overrides?.aiService ?? aiService,
  };
}

describe("POST /vectorize", () => {
  let testUser: { id: string; balanceMicroUsd: number };
  let testProject: { id: string };

  beforeEach(async () => {
    currentSessionUserId = `vectorize-test-user-${randomUUID()}`;
    testUser = await createTestUser({
      id: currentSessionUserId,
      balanceMicroUsd: 1_000_000,
    });
    testProject = await createTestProject(testUser.id);
  });

  it("queues a fal-ai/recraft/vectorize task and reserves the fixed quote", async () => {
    const { app } = createTestApp();
    const ownedUrl = `https://img.berryon.ai/projects/${testProject.id}/images/sample.png`;
    await getDb()
      .insert(aiImages)
      .values({
        projectId: testProject.id,
        userId: testUser.id,
        source: "upload",
        mediaType: "image",
        prompt: "Uploaded sample",
        model: "upload",
        r2Key: `projects/${testProject.id}/images/sample.png`,
        r2Url: ownedUrl,
        width: 512,
        height: 512,
        fileSize: 1024,
        mimeType: "image/png",
        costMicroUsd: 0,
        status: "completed",
      });

    const res = await app.request("/vectorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        imageData: ownedUrl,
      }),
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.task).toMatchObject({
      projectId: testProject.id,
      userId: testUser.id,
      type: "image_generate",
      status: "queued",
      provider: "fal",
      providerModel: "fal-ai/recraft/vectorize",
      reservedMicroUsd: 12_000,
      reservationStatus: "reserved",
    });

    const db = getDb();
    const [stored] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, json.data.task.id));
    expect(stored?.requestPayload).toMatchObject({
      operation: "vectorize",
      payload: {
        projectId: testProject.id,
        imageData: ownedUrl,
      },
    });

    const [updatedUser] = await db.select().from(user).where(eq(user.id, testUser.id));
    expect(updatedUser.balanceMicroUsd).toBe(988_000);
    const ledger = await db
      .select()
      .from(balanceLedger)
      .where(eq(balanceLedger.userId, testUser.id));
    expect(ledger).toHaveLength(1);
    expect(ledger[0]?.amountMicroUsd).toBe(-12_000);
  });

  it("rejects unowned CDN URLs with 403", async () => {
    const { app } = createTestApp();
    const res = await app.request("/vectorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        imageData: "https://img.berryon.ai/projects/other-project/images/unowned.png",
      }),
    });
    expect(res.status).toBe(403);
  });

  it("rejects non-HTTPS or empty imageData", async () => {
    const { app } = createTestApp();
    const res = await app.request("/vectorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: testProject.id,
        imageData: "not-a-url",
      }),
    });
    expect(res.status).toBe(400);
  });
});
