import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages, exploreAssets, exploreWorks, generationTasks } from "../../db/schema";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";

let currentSessionUserId: string | null = null;
let exploreRoute = new Hono();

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

type SeededTaskResult = {
  taskId: string;
  mediaId: string;
  imageUrl: string;
  requestPayload: {
    projectId: string;
    prompt: string;
    model: string;
    aspectRatio: string;
    imageSize: string;
    numberOfImages: number;
  };
};

type SeededExploreWork = SeededTaskResult & {
  workId: string;
  assetId: string;
  slug: string;
};

function createTestApp() {
  const app = new Hono();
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

async function seedImageTask(options: {
  userId: string;
  projectId: string;
  status?: "succeeded" | "failed" | "running";
  prompt?: string;
}): Promise<SeededTaskResult> {
  const db = getDb();
  const taskId = randomUUID();
  const mediaId = randomUUID();
  const prompt = options.prompt ?? "cinematic glass studio, product render, soft rim light";
  const imageUrl = `https://img.berryon.art/explore/${mediaId}.png`;
  const requestPayload = {
    projectId: options.projectId,
    prompt,
    model: "nano-banana-2",
    aspectRatio: "4:3",
    imageSize: "1K",
    numberOfImages: 1,
  };

  await db.insert(aiImages).values({
    id: mediaId,
    projectId: options.projectId,
    userId: options.userId,
    source: "ai",
    mediaType: "image",
    prompt,
    model: "nano-banana-2",
    aspectRatio: "4:3",
    imageSize: "1K",
    r2Key: `explore/${mediaId}.png`,
    r2Url: imageUrl,
    width: 1024,
    height: 768,
    fileSize: 512_000,
    mimeType: "image/png",
    creditsUsed: 8,
    status: "completed",
  });

  await db.insert(generationTasks).values({
    id: taskId,
    projectId: options.projectId,
    userId: options.userId,
    type: "image_generate",
    status: options.status ?? "succeeded",
    priority: 0,
    requestPayload,
    provider: "fal",
    providerModel: "nano-banana-2",
    creditsReserved: 8,
    creditsFromPermanent: 8,
    creditsReservationStatus: options.status === "failed" ? "refunded" : "consumed",
    attemptCount: options.status === "running" ? 1 : 0,
    resultImageId: mediaId,
    resultImageIds: [mediaId],
    resultUrls: [imageUrl],
    results: [{ mediaId, url: imageUrl, mediaType: "image" }],
    startedAt: new Date("2026-04-20T10:00:00.000Z"),
    finishedAt: options.status === "running" ? null : new Date("2026-04-20T10:01:00.000Z"),
  });

  return { taskId, mediaId, imageUrl, requestPayload };
}

async function seedPublicExploreWork(options: {
  userId: string;
  projectId: string;
  title?: string;
  promptVisibility?: "public" | "hidden";
}): Promise<SeededExploreWork> {
  const db = getDb();
  const taskResult = await seedImageTask({
    userId: options.userId,
    projectId: options.projectId,
    prompt: "public gallery prompt with detailed lighting instructions",
  });
  const workId = randomUUID();
  const assetId = randomUUID();
  const slug = `explore-work-${randomUUID()}`;

  await db.insert(exploreWorks).values({
    id: workId,
    slug,
    userId: options.userId,
    projectId: options.projectId,
    title: options.title ?? "Cinematic Product Study",
    description: "A public explore work seeded from a completed generation.",
    category: "product",
    tags: ["studio", "lighting"],
    coverAssetId: assetId,
    isPublic: true,
    promptVisibility: options.promptVisibility ?? "public",
    referencesVisibility: "hidden",
    remixAllowed: true,
    createdAt: new Date("2026-04-21T10:00:00.000Z"),
    updatedAt: new Date("2026-04-21T10:00:00.000Z"),
  });

  await db.insert(exploreAssets).values({
    id: assetId,
    workId,
    generationTaskId: taskResult.taskId,
    mediaId: taskResult.mediaId,
    mediaType: "image",
    sortOrder: 0,
    title: "Hero frame",
    promptSnapshot: taskResult.requestPayload.prompt,
    requestPayloadSnapshot: taskResult.requestPayload,
    provider: "fal",
    providerModel: "nano-banana-2",
    resultUrlSnapshot: taskResult.imageUrl,
    width: 1024,
    height: 768,
  });

  return { ...taskResult, workId, assetId, slug };
}

describe("explore routes", () => {
  beforeAll(async () => {
    await loadExploreRoute();
  });

  beforeEach(async () => {
    currentSessionUserId = null;
    await cleanupDatabase();
  });

  it("lists public works without authentication", async () => {
    const user = await createTestUser({ credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedPublicExploreWork({ userId: user.id, projectId: project.id });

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
      title: "Cinematic Product Study",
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
  });

  it("returns detail with public prompt when promptVisibility is public", async () => {
    const user = await createTestUser({ credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedPublicExploreWork({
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
    const seeded = await seedPublicExploreWork({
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

  it("publishes selected succeeded task results for the owner", async () => {
    currentSessionUserId = `explore-publish-user-${randomUUID()}`;
    const user = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedImageTask({ userId: user.id, projectId: project.id });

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
      coverUrl: seeded.imageUrl,
    });
    expect(json.data.work.assets).toHaveLength(1);
    expect(json.data.work.assets[0]).toMatchObject({
      generationTaskId: seeded.taskId,
      mediaId: seeded.mediaId,
      title: "Frame 01",
      prompt: seeded.requestPayload.prompt,
      requestPayload: seeded.requestPayload,
      provider: "fal",
      providerModel: "nano-banana-2",
      url: seeded.imageUrl,
    });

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
      resultUrlSnapshot: seeded.imageUrl,
      width: 1024,
      height: 768,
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
    const seeded = await seedPublicExploreWork({ userId: user.id, projectId: project.id });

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
