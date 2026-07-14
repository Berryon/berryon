import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { generationTasks } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";

let currentSessionUserId = `marketing-tool-midjourney-test-${randomUUID()}`;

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

import marketingToolsRoute from ".";

function createTestApp() {
  const services = createMockServices();
  const app = new Hono();

  app.use(
    "*",
    servicesMiddleware({
      aiService: services.aiService,
      r2Service: services.r2Service,
    }),
  );
  app.route("/marketing-tools", marketingToolsRoute);
  return app;
}

async function createSignedInUser() {
  currentSessionUserId = `marketing-tool-midjourney-test-${randomUUID()}`;
  const today = new Date().toISOString().slice(0, 10);
  await createTestUser({
    id: currentSessionUserId,
    credits: 1000,
    dailyGrantedAt: today,
    planTier: "pro",
    subscriptionStatus: "active",
    subscriptionGrantedAt: `${today.slice(0, 7)}-01`,
  });
}

describe("marketing-tools Midjourney route", () => {
  it("stores the fixed four-output contract", async () => {
    await createSignedInUser();
    const app = createTestApp();

    const res = await app.request("/marketing-tools/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        toolSlug: "gpt-image-2",
        prompt: "Create a premium product campaign.",
        model: "midjourney-v8.2",
        aspectRatio: "4:5",
        imageSize: "1K",
        numberOfImages: 4,
        midjourneyOptions: { raw: true, referenceStrength: 1 },
      }),
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    const [storedTask] = await getDb()
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, json.data.task.id));
    expect(storedTask.requestPayload).toMatchObject({
      operation: "generate",
      payload: {
        numberOfImages: 4,
        midjourneyOptions: { raw: true, referenceStrength: 1 },
      },
    });
  });
});
