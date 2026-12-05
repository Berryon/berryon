import { and, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, getDb } from "../../db";
import {
  aiImages,
  assetFolderDeleteReceipts,
  assetFolders,
  assets,
  mediaUploads,
  userStorageUsage,
} from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { folderDeleteTreeRoute } from "./folder-delete-tree";
import { foldersRoute } from "./folders";

const session = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => (session.userId ? { user: { id: session.userId } } : null)),
}));

async function fixture() {
  const owner = await createTestUser();
  const foreign = await createTestUser();
  const [root, retained, foreignFolder] = await db
    .insert(assetFolders)
    .values([
      { userId: owner.id, name: "Delete tree" },
      { userId: owner.id, name: "Retained" },
      { userId: foreign.id, name: "Foreign" },
    ])
    .returning();
  const [child] = await db
    .insert(assetFolders)
    .values({ userId: owner.id, name: "Child", parentId: root.id })
    .returning();
  const [deep] = await db
    .insert(assetFolders)
    .values({ userId: owner.id, name: "Deep", parentId: child.id })
    .returning();
  const [image, video, audio, prompt, retainedAsset, foreignAsset] = await db
    .insert(assets)
    .values([
      {
        userId: owner.id,
        folderId: root.id,
        type: "image",
        title: "Image",
        r2Key: `assets/${owner.id}/tree.png`,
        thumbnailR2Key: `assets/${owner.id}/tree-thumb.png`,
        fileSize: 100,
      },
      {
        userId: owner.id,
        folderId: child.id,
        type: "video",
        title: "Video",
        r2Key: `assets/${owner.id}/tree.mp4`,
        fileSize: 200,
      },
      {
        userId: owner.id,
        folderId: deep.id,
        type: "audio",
        title: "Audio",
        r2Key: `assets/${owner.id}/tree.mp3`,
        mimeType: "audio/mpeg",
        duration: 30,
        fileSize: 30,
      },
      {
        userId: owner.id,
        folderId: deep.id,
        type: "prompt",
        title: "Prompt",
        content: "Content",
        fileSize: 20,
      },
      {
        userId: owner.id,
        folderId: retained.id,
        type: "image",
        title: "Keep",
        r2Key: `assets/${owner.id}/keep.png`,
        fileSize: 400,
      },
      {
        userId: foreign.id,
        folderId: foreignFolder.id,
        type: "video",
        title: "Foreign",
        r2Key: `assets/${foreign.id}/keep.mp4`,
        fileSize: 1000,
      },
    ])
    .returning();
  await db.insert(userStorageUsage).values([
    {
      userId: owner.id,
      totalBytes: 750,
      imageCount: 2,
      videoCount: 1,
      promptCount: 1,
      canvasUploadBytes: 500,
      canvasUploadCount: 1,
    },
    { userId: foreign.id, totalBytes: 1000, videoCount: 1 },
  ]);
  const project = await createTestProject(owner.id);
  const [original] = await db
    .insert(aiImages)
    .values({
      userId: owner.id,
      projectId: project.id,
      source: "upload",
      mediaType: "image",
      r2Key: `projects/${project.id}/images/original.png`,
      r2Url: "https://example.com/original.png",
      fileSize: 500,
      width: 10,
      height: 10,
      mimeType: "image/png",
      status: "completed",
    })
    .returning();
  await db.update(assets).set({ sourceAiImageId: original.id }).where(eq(assets.id, image.id));
  const services = createMockServices();
  const app = new Hono()
    .use("*", servicesMiddleware(services))
    .route("/folders", folderDeleteTreeRoute)
    .route("/folders", foldersRoute);
  const request = (folderId = root.id) =>
    app.request("/folders/delete-tree", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ folderId }),
    });
  const receipt = (folderId = root.id) =>
    db.query.assetFolderDeleteReceipts.findFirst({
      where: eq(assetFolderDeleteReceipts.folderId, folderId),
    });
  const usage = () =>
    db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, owner.id) });
  session.userId = owner.id;
  return {
    owner,
    foreign,
    root,
    child,
    deep,
    retained,
    foreignFolder,
    image,
    video,
    audio,
    prompt,
    retainedAsset,
    foreignAsset,
    original,
    services,
    app,
    request,
    receipt,
    usage,
  };
}

describe("POST /folders/delete-tree", () => {
  beforeEach(() => {
    session.userId = null;
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("commits nested mixed-row deletion, exact quota and receipt before deleting independent keys", async () => {
    const f = await fixture();
    const physicalDelete = f.services.r2Service.delete.bind(f.services.r2Service);
    vi.spyOn(f.services.r2Service, "delete").mockImplementation(async (key) => {
      expect(await f.receipt()).toMatchObject({ folderCount: 3, assetCount: 4, cleanedAt: null });
      expect(
        await db
          .select()
          .from(assets)
          .where(inArray(assets.id, [f.image.id, f.video.id, f.audio.id, f.prompt.id])),
      ).toEqual([]);
      expect(await f.usage()).toMatchObject({
        totalBytes: 400,
        imageCount: 1,
        videoCount: 0,
        promptCount: 0,
      });
      return physicalDelete(key);
    });
    const response = await f.request();
    expect(await response.json()).toEqual({
      success: true,
      data: { deleted: true, folderCount: 3, assetCount: 4 },
    });
    expect(f.services.r2Service.getDeleteCalls().sort()).toEqual(
      [f.image.r2Key, f.image.thumbnailR2Key, f.video.r2Key, f.audio.r2Key].sort(),
    );
    expect(await f.receipt()).toMatchObject({ userId: f.owner.id, cleanedAt: expect.any(Date) });
    expect(await f.usage()).toMatchObject({
      totalBytes: 400,
      imageCount: 1,
      videoCount: 0,
      promptCount: 0,
      canvasUploadBytes: 500,
      canvasUploadCount: 1,
    });
    expect(await db.query.assets.findFirst({ where: eq(assets.id, f.retainedAsset.id) })).toEqual(
      f.retainedAsset,
    );
    expect(await db.query.assets.findFirst({ where: eq(assets.id, f.foreignAsset.id) })).toEqual(
      f.foreignAsset,
    );
    expect(await db.query.aiImages.findFirst({ where: eq(aiImages.id, f.original.id) })).toEqual(
      f.original,
    );
    expect(
      await db.query.assetFolders.findFirst({ where: eq(assetFolders.id, f.foreignFolder.id) }),
    ).toEqual(f.foreignFolder);
    expect(
      await db.query.userStorageUsage.findFirst({
        where: eq(userStorageUsage.userId, f.foreign.id),
      }),
    ).toMatchObject({ totalBytes: 1000, videoCount: 1 });
  });

  it("deletes a pure audio subtree, releases its bytes, and cleans every audio object key", async () => {
    const f = await fixture();
    await db.delete(assets).where(inArray(assets.id, [f.image.id, f.video.id, f.prompt.id]));
    const [voiced] = await db
      .insert(assets)
      .values({
        userId: f.owner.id,
        folderId: f.deep.id,
        type: "audio",
        title: "Voiced",
        r2Key: `assets/${f.owner.id}/tree-voice.mp3`,
        thumbnailR2Key: `assets/${f.owner.id}/tree-voice-thumb.jpg`,
        fileSize: 7,
      })
      .returning();
    // Only the two audio members (30 + 7 bytes) and the retained image (400 bytes) remain accounted.
    await db
      .update(userStorageUsage)
      .set({ totalBytes: 437, imageCount: 1, videoCount: 0, promptCount: 0 })
      .where(eq(userStorageUsage.userId, f.owner.id));
    expect(await (await f.request()).json()).toEqual({
      success: true,
      data: { deleted: true, folderCount: 3, assetCount: 2 },
    });
    expect(await f.usage()).toMatchObject({
      totalBytes: 400,
      imageCount: 1,
      videoCount: 0,
      promptCount: 0,
    });
    expect(await f.receipt()).toMatchObject({
      assetCount: 2,
      objectKeys: expect.arrayContaining([f.audio.r2Key, voiced.r2Key, voiced.thumbnailR2Key]),
      cleanedAt: expect.any(Date),
    });
    expect(f.services.r2Service.getDeleteCalls().sort()).toEqual(
      [f.audio.r2Key, voiced.r2Key, voiced.thumbnailR2Key].sort(),
    );
  });

  it("keeps durable keys after partial storage failure and retries without recounting or touching unrelated media", async () => {
    const f = await fixture();
    const physicalDelete = f.services.r2Service.delete.bind(f.services.r2Service);
    const deletion = vi
      .spyOn(f.services.r2Service, "delete")
      .mockImplementationOnce(physicalDelete)
      .mockRejectedValueOnce(new Error("Storage failure"));
    expect((await f.request()).status).toBe(500);
    expect(await f.receipt()).toMatchObject({ cleanedAt: null, folderCount: 3, assetCount: 4 });
    expect(
      await db.query.assetFolders.findFirst({ where: eq(assetFolders.id, f.root.id) }),
    ).toBeUndefined();
    const afterFailure = await f.usage();
    deletion.mockImplementation(physicalDelete);
    expect(await (await f.request()).json()).toEqual({
      success: true,
      data: { deleted: true, folderCount: 3, assetCount: 4 },
    });
    expect(await f.usage()).toEqual(afterFailure);
    expect(await f.receipt()).toMatchObject({ cleanedAt: expect.any(Date) });
    expect(deletion.mock.calls.map(([key]) => key)).not.toContain(f.original.r2Key);
    const calls = deletion.mock.calls.length;
    f.services.r2Service.setConfigured(false);
    expect((await f.request()).status).toBe(200);
    expect(deletion).toHaveBeenCalledTimes(calls);
  });

  it("retains a pending receipt while storage is unavailable and can recover later", async () => {
    const f = await fixture();
    f.services.r2Service.setConfigured(false);
    expect((await f.request()).status).toBe(503);
    expect(await f.receipt()).toMatchObject({ cleanedAt: null, assetCount: 4 });
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    f.services.r2Service.setConfigured(true);
    expect((await f.request()).status).toBe(200);
    expect(await f.usage()).toMatchObject({ totalBytes: 400, imageCount: 1 });
  });

  it("replays concurrent deletes from one receipt without double decrementing", async () => {
    const f = await fixture();
    const responses = await Promise.all([f.request(), f.request()]);
    for (const response of responses)
      expect(await response.json()).toEqual({
        success: true,
        data: { deleted: true, folderCount: 3, assetCount: 4 },
      });
    expect(await f.usage()).toMatchObject({
      totalBytes: 400,
      imageCount: 1,
      videoCount: 0,
      promptCount: 0,
    });
    expect(f.services.r2Service.getDeleteCalls()).toHaveLength(4);
    expect(await db.select().from(assetFolderDeleteReceipts)).toHaveLength(1);
  });

  it("deletes an empty root idempotently without requiring configured storage", async () => {
    const f = await fixture();
    const [empty] = await db
      .insert(assetFolders)
      .values({ userId: f.owner.id, name: "Empty" })
      .returning();
    f.services.r2Service.setConfigured(false);
    for (let attempt = 0; attempt < 2; ++attempt)
      expect(await (await f.request(empty.id)).json()).toEqual({
        success: true,
        data: { deleted: true, folderCount: 1, assetCount: 0 },
      });
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect(await f.usage()).toMatchObject({ totalBytes: 750, imageCount: 2 });
  });

  it("keeps missing/foreign roots and foreign receipts invisible and untouched", async () => {
    const f = await fixture();
    for (const id of [f.foreignFolder.id, crypto.randomUUID()])
      expect(await (await f.request(id)).json()).toEqual({
        success: true,
        data: { deleted: true, folderCount: 0, assetCount: 0 },
      });
    f.services.r2Service.setConfigured(false);
    expect((await f.request()).status).toBe(503);
    const pending = await f.receipt();
    session.userId = f.foreign.id;
    expect(await (await f.request()).json()).toEqual({
      success: true,
      data: { deleted: true, folderCount: 0, assetCount: 0 },
    });
    expect(await f.receipt()).toEqual(pending);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
  });

  it("preserves the old folder-only delete behavior", async () => {
    const f = await fixture();
    const response = await f.app.request("/folders/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ folderId: f.child.id }),
    });
    expect(response.status).toBe(200);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, f.video.id) })).toMatchObject({
      folderId: null,
    });
    expect(
      await db.query.assetFolders.findFirst({ where: eq(assetFolders.id, f.deep.id) }),
    ).toMatchObject({ parentId: f.root.id });
    expect(await f.receipt()).toBeUndefined();
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect(await f.usage()).toMatchObject({ totalBytes: 750, videoCount: 1 });
  });

  it("does not truncate deletion beyond the ordinary 50-item page", async () => {
    const f = await fixture();
    await db.insert(assets).values(
      Array.from({ length: 60 }, (_, index) => ({
        userId: f.owner.id,
        folderId: f.deep.id,
        type: "prompt",
        title: `Extra ${index}`,
        content: "x",
        fileSize: 1,
      })),
    );
    await db
      .update(userStorageUsage)
      .set({ totalBytes: 810, promptCount: 61 })
      .where(eq(userStorageUsage.userId, f.owner.id));
    expect(await (await f.request()).json()).toEqual({
      success: true,
      data: { deleted: true, folderCount: 3, assetCount: 64 },
    });
    expect(await f.usage()).toMatchObject({
      totalBytes: 400,
      imageCount: 1,
      videoCount: 0,
      promptCount: 0,
    });
    expect(
      await db
        .select()
        .from(assets)
        .where(and(eq(assets.userId, f.owner.id), eq(assets.folderId, f.deep.id))),
    ).toEqual([]);
  });

  it("deletes all folder batches and their boundary members in one receipt", async () => {
    const f = await fixture();
    const children = await db
      .insert(assetFolders)
      .values(
        Array.from({ length: 1001 }, (_, index) => ({
          userId: f.owner.id,
          parentId: f.root.id,
          name: `Z ${String(index).padStart(4, "0")}`,
        })),
      )
      .returning();
    await db.insert(assets).values({
      userId: f.owner.id,
      folderId: children[1000].id,
      type: "prompt",
      title: "Last batch",
      content: "x",
      fileSize: 1,
    });
    await db
      .update(userStorageUsage)
      .set({ totalBytes: 751, promptCount: 2 })
      .where(eq(userStorageUsage.userId, f.owner.id));
    expect(await (await f.request()).json()).toEqual({
      success: true,
      data: { deleted: true, folderCount: 1004, assetCount: 5 },
    });
    expect(await db.select().from(assetFolders).where(eq(assetFolders.userId, f.owner.id))).toEqual(
      [f.retained],
    );
    expect(await f.usage()).toMatchObject({
      totalBytes: 400,
      imageCount: 1,
      videoCount: 0,
      promptCount: 0,
    });
    expect(await f.receipt()).toMatchObject({
      folderCount: 1004,
      assetCount: 5,
      cleanedAt: expect.any(Date),
    });
  });

  it("checks every key batch before deleting any object and retries the complete receipt", async () => {
    const f = await fixture();
    const folderId = crypto.randomUUID();
    const keys = Array.from(
      { length: 1000 },
      (_, index) => `assets/${f.owner.id}/pending-${index}.png`,
    );
    await db.insert(assetFolderDeleteReceipts).values({
      folderId,
      userId: f.owner.id,
      objectKeys: [...keys, f.retainedAsset.r2Key as string],
      folderCount: 1,
      assetCount: 1001,
    });
    expect((await f.request(folderId)).status).toBe(500);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect(await f.receipt(folderId)).toMatchObject({ cleanedAt: null });
    const lastKey = `assets/${f.owner.id}/pending-last.png`;
    await db
      .update(assetFolderDeleteReceipts)
      .set({ objectKeys: [...keys, lastKey] })
      .where(eq(assetFolderDeleteReceipts.folderId, folderId));
    expect((await f.request(folderId)).status).toBe(200);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([...keys, lastKey]);
    expect(await f.receipt(folderId)).toMatchObject({ cleanedAt: expect.any(Date) });
    expect(await f.usage()).toMatchObject({
      totalBytes: 750,
      imageCount: 2,
      videoCount: 1,
      promptCount: 1,
    });
  });

  it("rejects reachable corrupt cycles before deleting rows, counters or objects", async () => {
    const f = await fixture();
    await db
      .update(assetFolders)
      .set({ parentId: f.deep.id })
      .where(eq(assetFolders.id, f.root.id));
    expect((await f.request()).status).toBe(400);
    expect(await f.receipt()).toBeUndefined();
    expect(await f.usage()).toMatchObject({
      totalBytes: 750,
      imageCount: 2,
      videoCount: 1,
      promptCount: 1,
    });
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, f.image.id) })).toBeDefined();
  });

  it.each(["library", "canvas", "upload"] as const)(
    "will not delete keys still referenced by unrelated %s rows",
    async (kind) => {
      const f = await fixture();
      let sharedKey = f.original.r2Key;
      if (kind === "library") sharedKey = f.retainedAsset.r2Key as string;
      if (kind === "upload") {
        sharedKey = `uploads/${f.owner.id}/original.png`;
        await db.insert(mediaUploads).values({
          userId: f.owner.id,
          purpose: "canvas",
          r2Key: sharedKey,
          stagingKey: `${sharedKey}.staging`,
          filename: "original.png",
          mimeType: "image/png",
          declaredSize: 20,
        });
      }
      await db.update(assets).set({ thumbnailR2Key: sharedKey }).where(eq(assets.id, f.image.id));
      expect((await f.request()).status).toBe(500);
      expect(await f.receipt()).toMatchObject({ cleanedAt: null });
      expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
      expect(await db.query.aiImages.findFirst({ where: eq(aiImages.id, f.original.id) })).toEqual(
        f.original,
      );
      expect(await db.query.assets.findFirst({ where: eq(assets.id, f.retainedAsset.id) })).toEqual(
        f.retainedAsset,
      );
    },
  );

  it("reconciles a lost commit acknowledgement before beginning physical deletion", async () => {
    const f = await fixture();
    const database = getDb();
    const transaction = database.transaction.bind(database);
    vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) => {
      await transaction(callback, config);
      throw new Error("Commit acknowledgement lost");
    });
    expect((await f.request()).status).toBe(200);
    expect(await f.receipt()).toMatchObject({ cleanedAt: expect.any(Date) });
    expect(f.services.r2Service.getDeleteCalls()).toHaveLength(4);
    expect(await f.usage()).toMatchObject({ totalBytes: 400, imageCount: 1 });
  });

  it("does not physically delete after a rolled-back preparation", async () => {
    const f = await fixture();
    const database = getDb();
    const transaction = database.transaction.bind(database);
    vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) =>
      transaction(async (tx) => {
        await callback(tx);
        throw new Error("Rollback before commit");
      }, config),
    );
    expect((await f.request()).status).toBe(500);
    expect(await f.receipt()).toBeUndefined();
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect(
      await db.query.assetFolders.findFirst({ where: eq(assetFolders.id, f.root.id) }),
    ).toEqual(f.root);
    expect(await f.usage()).toMatchObject({ totalBytes: 750, imageCount: 2 });
  });

  it("retains all physical objects while preparation and reconciliation outcomes are unknown", async () => {
    const f = await fixture();
    vi.spyOn(getDb(), "transaction")
      .mockRejectedValueOnce(new Error("Unknown commit"))
      .mockRejectedValueOnce(new Error("Reconciliation unavailable"));
    expect((await f.request()).status).toBe(500);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect(await f.receipt()).toBeUndefined();
    expect(await f.usage()).toMatchObject({ totalBytes: 750, imageCount: 2 });
  });

  it("requires authentication and validates identifiers", async () => {
    const f = await fixture();
    session.userId = null;
    expect((await f.request()).status).toBe(401);
    session.userId = f.owner.id;
    expect((await f.request("invalid")).status).toBe(400);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
  });
});
