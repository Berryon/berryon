// This suite covers task/route business behavior; resource ownership is exercised in media-upload-service.test.ts.
vi.mock("../../lib/media-resource-access", async (original) => ({
  ...(await original<typeof import("../../lib/media-resource-access")>()),
  assertMediaResourceAccess: vi.fn(async () => undefined),
  readVerifiedImageDimensions: vi.fn(async () => ({ width: 1, height: 1 })),
}));

import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";

let currentSessionUserId = `marketing-layerize-test-user-${randomUUID()}`;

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

import marketingToolsRoute from ".";

const TODAY_LOCAL = new Date().toISOString().slice(0, 10);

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

  return { app, ...services };
}

async function createSignedInUser() {
  currentSessionUserId = `marketing-layerize-test-user-${randomUUID()}`;
  return createTestUser({
    id: currentSessionUserId,
    credits: 1000,
    dailyGrantedAt: TODAY_LOCAL,
    planTier: "pro",
    subscriptionStatus: "active",
    subscriptionGrantedAt: `${TODAY_LOCAL.slice(0, 7)}-01`,
  });
}

function post(app: Hono, body: Record<string, unknown>) {
  return app.request("/marketing-tools/layerize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("marketing Layerize route", () => {
  it.each(["image-layer-separator", "seedream-5-pro-layerize"])(
    "normalizes %s submissions to the generic tool",
    async (toolSlug) => {
      const user = await createSignedInUser();
      const { app, r2Service } = createTestApp();
      const key = `users/${user.id}/marketing-tools/uploads/source.png`;
      const imageUrl = `https://img.berryon.art/${key}`;
      r2Service.setHeadSize(key, 2048);

      const response = await post(app, {
        toolSlug,
        imageUrl,
        model: "seedream-5-pro",
        mode: "fast",
      });

      expect(response.status).toBe(201);
      const json: any = await response.json();
      expect(json.success).toBe(true);
      expect(json.data.task).toMatchObject({
        projectId: null,
        userId: user.id,
        source: "marketing_tool",
        status: "queued",
        provider: "apimart",
        providerModel: "seedream-5-pro",
        creditsReserved: 0,
      });
      expect(json.data.task.requestPayload).toMatchObject({
        operation: "decompose",
        metadata: {
          marketingTool: {
            toolSlug: "image-layer-separator",
          },
          layerizeBilling: {
            complimentary: true,
            userChargeCap: 0,
          },
        },
        payload: {
          imageUrl,
          model: "seedream-5-pro",
          mode: "fast",
        },
      });
      expect(json.data.task.requestPayload.payload).not.toHaveProperty("projectId");
    },
  );

  it("rejects an image outside the signed-in user's marketing upload prefix", async () => {
    await createSignedInUser();
    const { app } = createTestApp();

    const response = await post(app, {
      toolSlug: "seedream-5-pro-layerize",
      imageUrl: "https://img.berryon.art/users/someone-else/marketing-tools/uploads/source.png",
      model: "seedream-5-pro",
      mode: "fast",
    });

    expect(response.status).toBe(400);
  });

  it("rejects mismatched model-specific fields before submission", async () => {
    const user = await createSignedInUser();
    const { app, r2Service } = createTestApp();
    const key = `users/${user.id}/marketing-tools/uploads/source.png`;
    const imageUrl = `https://img.berryon.art/${key}`;
    r2Service.setHeadSize(key, 2048);

    const missingBriaModel = await post(app, { toolSlug: "bria-ad-delayer", imageUrl });
    expect(missingBriaModel.status).toBe(400);

    const mismatchedModel = await post(app, {
      toolSlug: "bria-ad-delayer",
      imageUrl,
      model: "seedream-5-pro",
    });
    expect(mismatchedModel.status).toBe(400);

    const seedreamTextMode = await post(app, {
      toolSlug: "seedream-5-pro-layerize",
      imageUrl,
      model: "seedream-5-pro",
      textMode: "font",
    });
    expect(seedreamTextMode.status).toBe(400);

    const briaProcessingMode = await post(app, {
      toolSlug: "bria-ad-delayer",
      imageUrl,
      model: "bria-ad-delayer",
      mode: "fast",
    });
    expect(briaProcessingMode.status).toBe(400);
  });
});
