import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { exploreAssets, exploreWorks } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { MockR2Service } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { seedExploreCategory, seedExploreWork, seedProjectMedia } from "./explore-test-helpers";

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
  const routeModule = (await import("./index")) as { default: typeof exploreRoute };
  exploreRoute = routeModule.default;
}

describe("explore management routes", () => {
  beforeAll(async () => {
    await loadExploreRoute();
  });

  beforeEach(async () => {
    currentSessionUserId = null;
    r2Service = new MockR2Service();
    await cleanupDatabase();
  });

  it("lets the owner update metadata on one work", async () => {
    currentSessionUserId = `explore-update-owner-${randomUUID()}`;
    await seedExploreCategory({ slug: "local-services", sortOrder: 10 });
    const user = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({ userId: user.id, projectId: project.id });

    const res = await createTestApp().request("/api/explore/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workId: seeded.workId,
        title: "Updated public post",
        description: null,
        category: "portrait",
        publicCategorySlug: "local-services",
        tags: ["editorial"],
        promptVisibility: "hidden",
        referencesVisibility: "public",
        remixAllowed: false,
        coverAssetId: seeded.assetId,
      }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.work).toMatchObject({
      id: seeded.workId,
      title: "Updated public post",
      description: null,
      category: "portrait",
      publicCategorySlug: "local-services",
      tags: ["editorial"],
      promptVisibility: "hidden",
      referencesVisibility: "public",
      remixAllowed: false,
      coverAssetId: seeded.assetId,
    });
  });

  it("rejects unknown or inactive public categories when updating metadata", async () => {
    currentSessionUserId = `explore-update-category-${randomUUID()}`;
    await seedExploreCategory({
      slug: "inactive-category",
      sortOrder: 10,
      isActive: false,
    });
    const user = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({ userId: user.id, projectId: project.id });

    for (const publicCategorySlug of ["missing-category", "inactive-category"]) {
      const res = await createTestApp().request("/api/explore/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workId: seeded.workId,
          publicCategorySlug,
        }),
      });

      expect(res.status).toBe(400);
      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("BAD_REQUEST");
    }
  });

  it("rejects metadata updates from a non-owner", async () => {
    const owner = await createTestUser({ credits: 1000 });
    const project = await createTestProject(owner.id);
    const seeded = await seedExploreWork({ userId: owner.id, projectId: project.id });
    currentSessionUserId = `explore-update-other-${randomUUID()}`;
    await createTestUser({ id: currentSessionUserId, credits: 1000 });

    const res = await createTestApp().request("/api/explore/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId, title: "No access" }),
    });

    expect(res.status).toBe(403);
    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("FORBIDDEN");
  });

  it("lists only valid project media with current selection order", async () => {
    currentSessionUserId = `explore-media-owner-${randomUUID()}`;
    const user = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({ userId: user.id, projectId: project.id });
    const validVideo = await seedProjectMedia({
      userId: user.id,
      projectId: project.id,
      mediaType: "video",
    });
    const pending = await seedProjectMedia({
      userId: user.id,
      projectId: project.id,
      status: "pending",
    });
    const missingUrl = await seedProjectMedia({
      userId: user.id,
      projectId: project.id,
      r2Url: "",
    });
    const zeroWidth = await seedProjectMedia({
      userId: user.id,
      projectId: project.id,
      width: 0,
    });
    const audio = await seedProjectMedia({
      userId: user.id,
      projectId: project.id,
      mediaType: "audio",
    });

    const res = await createTestApp().request("/api/explore/project-media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId, size: 20 }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.work).toMatchObject({
      id: seeded.workId,
      projectId: project.id,
      coverAssetId: seeded.assetId,
    });
    expect(json.data.currentAssets).toEqual([
      expect.objectContaining({
        assetId: seeded.assetId,
        mediaId: seeded.mediaId,
        sortOrder: 0,
        title: "Hero frame",
      }),
    ]);
    expect(json.data.media.map((item: any) => item.id).sort()).toEqual(
      [seeded.mediaId, validVideo.mediaId].sort(),
    );
    expect(json.data.media.map((item: any) => item.id)).not.toEqual(
      expect.arrayContaining([
        pending.mediaId,
        missingUrl.mediaId,
        zeroWidth.mediaId,
        audio.mediaId,
      ]),
    );
    expect(json.data.nextCursor).toBeNull();
  });

  it("rejects asset updates with media from another project or user", async () => {
    currentSessionUserId = `explore-assets-owner-${randomUUID()}`;
    const owner = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(owner.id);
    const otherOwnerProject = await createTestProject(owner.id);
    const otherUser = await createTestUser({ credits: 1000 });
    const otherUserProject = await createTestProject(otherUser.id);
    const seeded = await seedExploreWork({ userId: owner.id, projectId: project.id });
    const otherProjectMedia = await seedProjectMedia({
      userId: owner.id,
      projectId: otherOwnerProject.id,
    });
    const otherUserMedia = await seedProjectMedia({
      userId: otherUser.id,
      projectId: otherUserProject.id,
    });

    for (const mediaId of [otherProjectMedia.mediaId, otherUserMedia.mediaId]) {
      const res = await createTestApp().request("/api/explore/update-assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workId: seeded.workId,
          selectedMedia: [{ mediaId }],
          coverMediaId: mediaId,
        }),
      });

      expect(res.status).toBe(400);
      const json: any = await res.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("BAD_REQUEST");
    }
  });

  it("replaces only the target work assets and leaves another post intact", async () => {
    currentSessionUserId = `explore-replace-owner-${randomUUID()}`;
    const user = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(user.id);
    const target = await seedExploreWork({ userId: user.id, projectId: project.id });
    const untouched = await seedExploreWork({ userId: user.id, projectId: project.id });
    const upload = await seedProjectMedia({
      userId: user.id,
      projectId: project.id,
      source: "upload",
      prompt: null,
      model: null,
    });
    const copySpy = vi.spyOn(r2Service, "copyObject");

    const res = await createTestApp().request("/api/explore/update-assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workId: target.workId,
        selectedMedia: [{ mediaId: upload.mediaId, title: "Uploaded frame" }],
        coverMediaId: upload.mediaId,
      }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.work.assets).toHaveLength(1);
    const [publishedAsset] = json.data.work.assets;
    const expectedPublishedKey = `explore/${target.workId}/assets/${publishedAsset.id}.png`;
    expect(json.data.work.assets[0]).toMatchObject({
      generationTaskId: null,
      mediaId: upload.mediaId,
      title: "Uploaded frame",
      provider: "upload",
      providerModel: "unknown",
      url: `https://img.berryon.art/${expectedPublishedKey}`,
    });
    expect(copySpy).toHaveBeenCalledWith(upload.r2Key, expectedPublishedKey);
    expect(json.data.work.coverAssetId).toBe(json.data.work.assets[0].id);

    const targetAssets = await getDb()
      .select()
      .from(exploreAssets)
      .where(eq(exploreAssets.workId, target.workId));
    const untouchedAssets = await getDb()
      .select()
      .from(exploreAssets)
      .where(eq(exploreAssets.workId, untouched.workId));

    expect(targetAssets).toHaveLength(1);
    expect(targetAssets[0]).toMatchObject({
      mediaId: upload.mediaId,
      provider: "upload",
      providerModel: "unknown",
      resultUrlSnapshot: `https://img.berryon.art/${expectedPublishedKey}`,
    });
    expect(untouchedAssets).toHaveLength(1);
    expect(untouchedAssets[0].mediaId).toBe(untouched.mediaId);
  });

  it("reuses existing published asset snapshots when media stays selected", async () => {
    currentSessionUserId = `explore-reuse-owner-${randomUUID()}`;
    const user = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({ userId: user.id, projectId: project.id });
    const copySpy = vi.spyOn(r2Service, "copyObject");

    const res = await createTestApp().request("/api/explore/update-assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workId: seeded.workId,
        selectedMedia: [{ mediaId: seeded.mediaId, title: "Retitled hero" }],
        coverMediaId: seeded.mediaId,
      }),
    });

    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.success).toBe(true);
    expect(copySpy).not.toHaveBeenCalled();
    expect(json.data.work.assets).toHaveLength(1);
    expect(json.data.work.assets[0]).toMatchObject({
      id: seeded.assetId,
      mediaId: seeded.mediaId,
      title: "Retitled hero",
      url: seeded.imageUrl,
    });

    const targetAssets = await getDb()
      .select()
      .from(exploreAssets)
      .where(eq(exploreAssets.workId, seeded.workId));

    expect(targetAssets).toHaveLength(1);
    expect(targetAssets[0]).toMatchObject({
      id: seeded.assetId,
      mediaId: seeded.mediaId,
      title: "Retitled hero",
      r2Key: `explore/${seeded.workId}/assets/${seeded.assetId}.png`,
      resultUrlSnapshot: seeded.imageUrl,
    });
  });

  it("soft-deletes a work and hides it from public list and detail", async () => {
    currentSessionUserId = `explore-delete-owner-${randomUUID()}`;
    const user = await createTestUser({ id: currentSessionUserId, credits: 1000 });
    const project = await createTestProject(user.id);
    const seeded = await seedExploreWork({ userId: user.id, projectId: project.id });

    const deleteRes = await createTestApp().request("/api/explore/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId }),
    });

    expect(deleteRes.status).toBe(200);
    const deleteJson: any = await deleteRes.json();
    expect(deleteJson.success).toBe(true);
    expect(deleteJson.data).toEqual({ deleted: true, workId: seeded.workId });

    const [deletedWork] = await getDb()
      .select({ deletedAt: exploreWorks.deletedAt })
      .from(exploreWorks)
      .where(and(eq(exploreWorks.id, seeded.workId), eq(exploreWorks.userId, user.id)));
    expect(deletedWork?.deletedAt).toBeInstanceOf(Date);

    const listRes = await createTestApp().request("/api/explore/list", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ size: 20 }),
    });
    const listJson: any = await listRes.json();
    expect(listJson.data.works).toHaveLength(0);

    const detailRes = await createTestApp().request("/api/explore/detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workId: seeded.workId }),
    });

    expect(detailRes.status).toBe(404);
  });
});
