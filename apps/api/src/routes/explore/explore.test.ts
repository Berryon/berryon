import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { exploreAssets, exploreWorks, generationTasks, projects } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { MockR2Service } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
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

  try {
    const routeModule = (await import(routeModulePath)) as { default: typeof exploreRoute };
    exploreRoute = routeModule.default;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isMissingExploreRoute =
      message.includes("Cannot find module './index'") ||
      message.includes("Failed to load url ./index");

    if (!isMissingExploreRoute) {
      throw error;
    }

    exploreRoute = new Hono();
  }
}

describe("explore routes", () => {
  beforeAll(async () => {
    await loadExploreRoute();
  });

  beforeEach(async () => {
    currentSessionUserId = null;
    r2Service = new MockR2Service();
    await cleanupDatabase();
  });

  it("lists only public non-deleted works without authentication", async () => {
    const user = await createTestUser({ credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      title: "Visible Public Work",
    });
    const privateWork = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      title: "Private Work",
      isPublic: false,
    });
    const deletedWork = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      title: "Deleted Work",
      deletedAt: new Date("2026-04-22T10:00:00.000Z"),
    });

    const app = createTestApp();
    const res = await app.request("/api/explore/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ size: 20 }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.nextCursor).toBeNull();
    expect(json.data.works).toHaveLength(1);
    expect(json.data.works[0]).toMatchObject({
      id: seeded.workId,
      slug: seeded.slug,
      title: "Visible Public Work",
      description: "A public explore work seeded from a completed generation.",
      category: "product",
      tags: ["studio", "lighting"],
      coverAssetId: seeded.assetId,
      coverUrl: seeded.imageUrl,
      coverWidth: 1024,
      coverHeight: 768,
      mediaCount: 1,
      remixAllowed: true,
      author: {
        id: user.id,
        name: user.name,
      },
    });
    expect(json.data.works.some((work: any) => work.id === privateWork.workId)).toBe(false);
    expect(json.data.works.some((work: any) => work.id === deletedWork.workId)).toBe(false);
  });

  it("returns detail with public prompt when promptVisibility is public", async () => {
    const user = await createTestUser({ credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      promptVisibility: "public",
    });

    const app = createTestApp();
    const res = await app.request("/api/explore/detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.work).toMatchObject({
      id: seeded.workId,
      promptVisibility: "public",
      referencesVisibility: "hidden",
    });
    expect(json.data.work.assets).toHaveLength(1);
    expect(json.data.work.assets[0]).toMatchObject({
      id: seeded.assetId,
      workId: seeded.workId,
      generationTaskId: seeded.taskId,
      mediaId: seeded.mediaId,
      mediaType: "image",
      url: seeded.imageUrl,
      width: 1024,
      height: 768,
      duration: null,
      title: "Hero frame",
      sortOrder: 0,
      prompt: seeded.requestPayload.prompt,
      provider: "fal",
      providerModel: "nano-banana-2",
      requestPayload: seeded.requestPayload,
      references: [],
    });
  });

  it("hides prompt when promptVisibility is hidden", async () => {
    const user = await createTestUser({ credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      promptVisibility: "hidden",
    });

    const app = createTestApp();
    const res = await app.request("/api/explore/detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.work.promptVisibility).toBe("hidden");
    expect(json.data.work.assets).toHaveLength(1);
    expect(json.data.work.assets[0].prompt).toBeNull();
  });

  it("returns not found for private or deleted work detail", async () => {
    const user = await createTestUser({ credits: 1000 });
    const project = await createTestProject(user.id);
    const privateWork = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      isPublic: false,
    });
    const deletedWork = await seedExploreWork({
      userId: user.id,
      projectId: project.id,
      deletedAt: new Date("2026-04-22T10:00:00.000Z"),
    });

    const app = createTestApp();

    for (const work of [privateWork, deletedWork]) {
      const res = await app.request("/api/explore/detail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workId: work.workId }),
      });

      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toContain("application/json");
      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("NOT_FOUND");
    }
  });

  it("publishes selected succeeded task results for the owner", async () => {
    currentSessionUserId = `explore-publish-user-${randomUUID()}`;
    const user = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedImageTask({ userId: user.id, projectId: project.id });
    const copySpy = vi.spyOn(r2Service, "copyObject");

    const app = createTestApp();
    const res = await app.request("/api/explore/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        title: "Published Explore Work",
        description: "Selected result from a succeeded generation task.",
        category: "concept",
        tags: ["cinematic", "product"],
        promptVisibility: "public",
        referencesVisibility: "hidden",
        remixAllowed: true,
        selectedAssets: [{ taskId: seeded.taskId, mediaId: seeded.mediaId, title: "Frame 01" }],
        coverMediaId: seeded.mediaId,
      }),
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.work).toMatchObject({
      title: "Published Explore Work",
      description: "Selected result from a succeeded generation task.",
      category: "concept",
      tags: ["cinematic", "product"],
      promptVisibility: "public",
      referencesVisibility: "hidden",
      remixAllowed: true,
      mediaCount: 1,
    });
    expect(json.data.work.coverUrl).toMatch(
      new RegExp(`^https://img\\.berryon\\.art/explore/${json.data.work.id}/assets/`),
    );
    expect(json.data.work.coverUrl).not.toBe(seeded.imageUrl);
    expect(json.data.work.assets).toHaveLength(1);
    const [publishedAsset] = json.data.work.assets;
    const expectedPublishedKey = `explore/${json.data.work.id}/assets/${publishedAsset.id}.png`;
    expect(json.data.work.assets[0]).toMatchObject({
      generationTaskId: seeded.taskId,
      mediaId: seeded.mediaId,
      title: "Frame 01",
      prompt: seeded.requestPayload.prompt,
      requestPayload: seeded.requestPayload,
      provider: "fal",
      providerModel: "nano-banana-2",
      url: `https://img.berryon.art/${expectedPublishedKey}`,
    });
    expect(copySpy).toHaveBeenCalledWith(seeded.r2Key, expectedPublishedKey);

    const works = await getDb().select().from(exploreWorks).where(eq(exploreWorks.userId, user.id));
    expect(works).toHaveLength(1);
    expect(works[0]).toMatchObject({
      projectId: project.id,
      title: "Published Explore Work",
      promptVisibility: "public",
      remixAllowed: true,
    });

    const assets = await getDb()
      .select()
      .from(exploreAssets)
      .where(eq(exploreAssets.workId, works[0].id));
    expect(assets).toHaveLength(1);
    expect(assets[0]).toMatchObject({
      generationTaskId: seeded.taskId,
      mediaId: seeded.mediaId,
      promptSnapshot: seeded.requestPayload.prompt,
      resultUrlSnapshot: `https://img.berryon.art/${expectedPublishedKey}`,
      width: 1024,
      height: 768,
    });

    await getDb().delete(projects).where(eq(projects.id, project.id));

    const detailAfterSourceDelete = await app.request("/api/explore/detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: json.data.work.id }),
    });
    expect(detailAfterSourceDelete.status).toBe(200);
    const detailJson: any = await detailAfterSourceDelete.json();
    expect(detailJson.data.work.coverUrl).toBe(`https://img.berryon.art/${expectedPublishedKey}`);
  });

  it("publishes legacy succeeded task results without canonical results JSON", async () => {
    currentSessionUserId = `explore-legacy-publish-user-${randomUUID()}`;
    const user = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedImageTask({ userId: user.id, projectId: project.id });

    await getDb()
      .update(generationTasks)
      .set({ results: null })
      .where(eq(generationTasks.id, seeded.taskId));

    const app = createTestApp();
    const res = await app.request("/api/explore/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        title: "Published Legacy Explore Work",
        selectedAssets: [{ taskId: seeded.taskId, mediaId: seeded.mediaId, title: "Legacy frame" }],
        coverMediaId: seeded.mediaId,
      }),
    });

    expect(res.status).toBe(201);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.work.assets[0]).toMatchObject({
      generationTaskId: seeded.taskId,
      mediaId: seeded.mediaId,
      title: "Legacy frame",
      url: expect.stringMatching(/^https:\/\/img\.berryon\.art\/explore\//),
    });
  });

  it("rejects publishing another user's task", async () => {
    currentSessionUserId = `explore-owner-${randomUUID()}`;
    const owner = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const ownerProject = await createTestProject(owner.id);
    const otherUser = await createTestUser({ credits: 1000 });
    const otherProject = await createTestProject(otherUser.id);
    const otherTask = await seedImageTask({ userId: otherUser.id, projectId: otherProject.id });

    const app = createTestApp();
    const res = await app.request("/api/explore/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: ownerProject.id,
        title: "Should Not Publish",
        selectedAssets: [
          { taskId: otherTask.taskId, mediaId: otherTask.mediaId, title: "Foreign task" },
        ],
      }),
    });

    expect(res.status).toBe(403);
    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("FORBIDDEN");
  });

  it("rejects publishing failed or running tasks", async () => {
    currentSessionUserId = `explore-non-succeeded-${randomUUID()}`;
    const user = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(user.id);
    const app = createTestApp();

    for (const status of ["failed", "running"] as const) {
      const seeded = await seedImageTask({ userId: user.id, projectId: project.id, status });
      const res = await app.request("/api/explore/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          title: `Reject ${status} task`,
          selectedAssets: [{ taskId: seeded.taskId, mediaId: seeded.mediaId }],
        }),
      });

      expect(res.status).toBe(400);
      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("BAD_REQUEST");
    }
  });

  it("requires authentication for publish, save, and remix", async () => {
    const user = await createTestUser({ credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({ userId: user.id, projectId: project.id });

    const app = createTestApp();
    const publishRes = await app.request("/api/explore/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        title: "Requires Auth",
        selectedAssets: [{ taskId: seeded.taskId, mediaId: seeded.mediaId }],
      }),
    });
    const saveRes = await app.request("/api/explore/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId, assetId: seeded.assetId }),
    });
    const remixRes = await app.request("/api/explore/remix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assetId: seeded.assetId }),
    });

    expect(publishRes.status).toBe(401);
    const publishJson: any = await publishRes.json();
    expect(publishJson.success).toBe(false);
    expect(publishJson.error.code).toBe("UNAUTHORIZED");

    expect(saveRes.status).toBe(401);
    const saveJson: any = await saveRes.json();
    expect(saveJson.success).toBe(false);
    expect(saveJson.error.code).toBe("UNAUTHORIZED");

    expect(remixRes.status).toBe(401);
    const remixJson: any = await remixRes.json();
    expect(remixJson.success).toBe(false);
    expect(remixJson.error.code).toBe("UNAUTHORIZED");
  });
});
