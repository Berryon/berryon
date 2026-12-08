import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { exploreAssets, generationTasks } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { MockR2Service } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { seedExploreWork, seedImageTask } from "./explore-test-helpers";

let currentSessionUserId: string | null = null;
let exploreRoute = new Hono();
let r2Service = new MockR2Service();

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => {
    if (!currentSessionUserId) {
      return null;
    }

    return {
      user: {
        id: currentSessionUserId,
        name: "Test User",
        email: `${currentSessionUserId}@example.com`,
      },
      session: { id: `test-session-${currentSessionUserId}` },
    };
  }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));

function createTestApp() {
  const app = new Hono();
  app.use("*", servicesMiddleware({ r2Service }));
  app.route("/api/explore", exploreRoute);
  return app;
}

async function loadExploreRoute() {
  const routeModulePath = "./index";
  const routeModule = (await import(routeModulePath)) as { default: typeof exploreRoute };
  exploreRoute = routeModule.default;
}

describe("explore authenticated route regressions", () => {
  beforeAll(async () => {
    await loadExploreRoute();
  });

  beforeEach(async () => {
    currentSessionUserId = null;
    r2Service = new MockR2Service();
  });

  it("rejects remix when prompt visibility is hidden", async () => {
    currentSessionUserId = `explore-remix-hidden-prompt-${randomUUID()}`;
    const user = await createTestUser({ id: currentSessionUserId, balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      promptVisibility: "hidden",
    });

    const res = await createTestApp().request("/api/explore/remix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assetId: seeded.assetId }),
    });

    expect(res.status).toBe(403);
    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("FORBIDDEN");
  });

  it("strips hidden references from remix payloads", async () => {
    currentSessionUserId = `explore-remix-hidden-refs-${randomUUID()}`;
    const user = await createTestUser({ id: currentSessionUserId, balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      promptVisibility: "public",
    });
    const taggedPayload = {
      operation: "image_generate",
      payload: {
        prompt: seeded.requestPayload.prompt,
        model: seeded.requestPayload.model,
        aspectRatio: seeded.requestPayload.aspectRatio,
        referenceImages: ["https://img.berryon.ai/references/ref-1.png"],
        imageUrl: "https://img.berryon.ai/references/source.png",
      },
    };

    await getDb()
      .update(exploreAssets)
      .set({ requestPayloadSnapshot: taggedPayload })
      .where(eq(exploreAssets.id, seeded.assetId));

    const res = await createTestApp().request("/api/explore/remix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assetId: seeded.assetId }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    const requestPayload = json.data.requestPayload;
    expect(requestPayload.operation).toBe("image_generate");
    expect(requestPayload.payload).toMatchObject({
      prompt: seeded.requestPayload.prompt,
      model: seeded.requestPayload.model,
      aspectRatio: seeded.requestPayload.aspectRatio,
    });
    expect(requestPayload.payload).not.toHaveProperty("referenceImages");
    expect(requestPayload.payload).not.toHaveProperty("imageUrl");
  });

  it("publishes prompt snapshots from tagged task payloads", async () => {
    currentSessionUserId = `explore-publish-tagged-${randomUUID()}`;
    const user = await createTestUser({ id: currentSessionUserId, balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const seeded = await seedImageTask({ userId: user.id, projectId: project.id });
    const taggedPayload = {
      operation: "image_generate",
      payload: {
        prompt: "nested tagged publish prompt",
        model: seeded.requestPayload.model,
        aspectRatio: seeded.requestPayload.aspectRatio,
      },
    };

    await getDb()
      .update(generationTasks)
      .set({ requestPayload: taggedPayload })
      .where(eq(generationTasks.id, seeded.taskId));

    const res = await createTestApp().request("/api/explore/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        title: "Tagged Payload Publish",
        promptVisibility: "public",
        selectedAssets: [{ taskId: seeded.taskId, mediaId: seeded.mediaId }],
      }),
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    const asset = json.data.work.assets[0];
    expect(asset.prompt).toBe("nested tagged publish prompt");
    expect(asset.requestPayload).toMatchObject(taggedPayload);
  });

  it("rejects saving an asset that does not belong to the public work", async () => {
    currentSessionUserId = `explore-save-asset-${randomUUID()}`;
    const user = await createTestUser({ id: currentSessionUserId, balanceMicroUsd: 10_000_000 });
    const project = await createTestProject(user.id);
    const first = await seedExploreWork({ userId: user.id, projectId: project.id, title: "First" });
    const second = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      title: "Second",
    });

    const res = await createTestApp().request("/api/explore/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: first.workId, assetId: second.assetId }),
    });

    expect(res.status).toBe(404);
    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("NOT_FOUND");
  });
});
