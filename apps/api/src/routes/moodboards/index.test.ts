import { getPlanEntitlements, type MoodboardDetail, type MoodboardSummary } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, getDb } from "../../db";
import { assets, moodboardItems, moodboards } from "../../db/schema";
import { getWorkspaceStorageUsage, incrementCanvasUpload } from "../../lib/storage-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices, MockR2Service } from "../../test/mocks";
import { createTestUser } from "../../test/setup";
import moodboardsRoute from "./index";

type ApiJson<T> = { success: true; data: T };
type MoodboardListJson = ApiJson<{ items: MoodboardSummary[]; nextCursor: string | null }>;
type MoodboardDetailJson = ApiJson<MoodboardDetail>;

const sessionState = vi.hoisted(() => ({
  userId: null as string | null,
}));

const dnsState = vi.hoisted(() => ({
  addresses: [{ address: "93.184.216.34" }],
}));

vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(async () => dnsState.addresses),
}));

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockImplementation(async () => {
    if (!sessionState.userId) return null;

    return {
      user: {
        id: sessionState.userId,
        name: "Test User",
        email: `${sessionState.userId}@example.com`,
      },
      session: { id: `test-session-${sessionState.userId}` },
    };
  }),
}));

function createTestApp(r2Service?: MockR2Service) {
  const services = createMockServices();
  const app = new Hono();
  app.use(
    "*",
    servicesMiddleware({
      aiService: services.aiService,
      r2Service: r2Service ?? services.r2Service,
    }),
  );
  app.route("/api/moodboards", moodboardsRoute);
  return app;
}

async function linkedImageFixture() {
  const user = await createTestUser();
  sessionState.userId = user.id;
  const [board] = await db
    .insert(moodboards)
    .values({ userId: user.id, name: "Linked references" })
    .returning();
  const imageData = await sharp({
    create: { width: 64, height: 48, channels: 4, background: { r: 18, g: 18, b: 18, alpha: 1 } },
  })
    .png()
    .toBuffer();
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(imageData, {
          status: 200,
          headers: { "content-type": "image/png", "content-length": String(imageData.length) },
        }),
    ),
  );
  const r2Service = new MockR2Service();
  const app = createTestApp(r2Service);
  return {
    user,
    board,
    imageData,
    r2Service,
    add: () =>
      app.request("/api/moodboards/add-from-url", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          moodboardId: board.id,
          url: "https://example.com/references/soft-light.png",
        }),
      }),
  };
}

async function createImageAsset(userId: string, title: string) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const [asset] = await db
    .insert(assets)
    .values({
      userId,
      type: "image",
      title,
      r2Key: `assets/${userId}/${suffix}.png`,
      r2Url: `https://img.berryon.art/assets/${suffix}.png`,
      thumbnailR2Url: `https://img.berryon.art/assets/${suffix}-thumb.png`,
      fileSize: 1024,
      mimeType: "image/png",
      width: 1200,
      height: 900,
    })
    .returning();
  return asset;
}

async function createVideoAsset(userId: string) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const [asset] = await db
    .insert(assets)
    .values({
      userId,
      type: "video",
      title: "Video reference",
      r2Key: `assets/${userId}/${suffix}.mp4`,
      r2Url: `https://img.berryon.art/assets/${suffix}.mp4`,
      fileSize: 4096,
      mimeType: "video/mp4",
      width: 1280,
      height: 720,
      duration: 5,
    })
    .returning();
  return asset;
}

async function createPromptAsset(userId: string) {
  const [asset] = await db
    .insert(assets)
    .values({
      userId,
      type: "prompt",
      title: "Prompt reference",
      content: "Warm editorial daylight",
      fileSize: 24,
    })
    .returning();
  return asset;
}

describe("moodboard routes", () => {
  beforeEach(async () => {
    sessionState.userId = null;
    dnsState.addresses = [{ address: "93.184.216.34" }];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("creates, lists, and reads a user-owned moodboard with ordered image assets", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;
    const first = await createImageAsset(user.id, "Glass texture");
    const second = await createImageAsset(user.id, "Soft light");
    const app = createTestApp();

    const create = await app.request("/api/moodboards/create", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Soft Glass",
        description: "Reflective editorial surfaces",
        tags: [" editorial ", "glass"],
        styleSummary: "Soft daylight, reflective glass, restrained contrast.",
        assetIds: [first.id, second.id],
        coverAssetId: second.id,
      }),
    });
    const created = (await create.json()) as MoodboardDetailJson;

    expect(create.status).toBe(201);
    expect(created.data).toMatchObject({
      name: "Soft Glass",
      imageCount: 2,
      coverImage: { assetId: second.id },
      tags: ["editorial", "glass"],
    });

    const list = await app.request("/api/moodboards/list", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    const listed = (await list.json()) as MoodboardListJson;

    expect(list.status).toBe(200);
    expect(listed.data.items).toHaveLength(1);
    expect(listed.data.items[0]).toMatchObject({
      id: created.data.id,
      previewImages: [{ assetId: first.id }, { assetId: second.id }],
    });

    const get = await app.request("/api/moodboards/get", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ moodboardId: created.data.id }),
    });
    const detail = (await get.json()) as MoodboardDetailJson;

    expect(get.status).toBe(200);
    expect(detail.data.items.map((item: { assetId: string }) => item.assetId)).toEqual([
      first.id,
      second.id,
    ]);
  });

  it("keeps list summaries bounded while detail returns all moodboard images", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;
    const imageAssets = await Promise.all(
      Array.from({ length: 6 }, (_, index) => createImageAsset(user.id, `Reference ${index + 1}`)),
    );
    const app = createTestApp();
    const post = (path: string, json: Record<string, unknown>) =>
      app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(json),
      });

    const created = (await (
      await post("/api/moodboards/create", {
        name: "Large Board",
        assetIds: imageAssets.map((asset) => asset.id),
      })
    ).json()) as MoodboardDetailJson;
    const listed = (await (await post("/api/moodboards/list", {})).json()) as MoodboardListJson;
    const detail = (await (
      await post("/api/moodboards/get", { moodboardId: created.data.id })
    ).json()) as MoodboardDetailJson;

    expect(listed.data.items[0]).toMatchObject({ id: created.data.id, imageCount: 6 });
    expect(listed.data.items[0].previewImages.map((image) => image.assetId)).toEqual(
      imageAssets.slice(0, 4).map((asset) => asset.id),
    );
    expect(detail.data.items.map((item) => item.assetId)).toEqual(
      imageAssets.map((asset) => asset.id),
    );
  });
  it("paginates moodboards by updated time and id without skipping newer UUIDs", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;
    const app = createTestApp();
    await db.insert(moodboards).values([
      {
        id: "55555555-5555-4555-8555-555555555555",
        userId: user.id,
        name: "Newest",
        updatedAt: new Date("2026-01-03T00:00:00.000Z"),
      },
      {
        id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
        userId: user.id,
        name: "Middle",
        updatedAt: new Date("2026-01-02T00:00:00.000Z"),
      },
      {
        id: "11111111-1111-4111-8111-111111111111",
        userId: user.id,
        name: "Oldest",
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ]);

    const firstPage = await app.request("/api/moodboards/list", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ limit: 1 }),
    });
    const firstListed = (await firstPage.json()) as MoodboardListJson;

    const secondPage = await app.request("/api/moodboards/list", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ limit: 1, cursor: firstListed.data.nextCursor }),
    });
    const secondListed = (await secondPage.json()) as MoodboardListJson;

    expect(firstPage.status).toBe(200);
    expect(firstListed.data.items.map((item) => item.name)).toEqual(["Newest"]);
    expect(secondPage.status).toBe(200);
    expect(secondListed.data.items.map((item) => item.name)).toEqual(["Middle"]);
  });

  it("rejects foreign assets and non-image assets", async () => {
    const user = await createTestUser();
    const otherUser = await createTestUser();
    sessionState.userId = user.id;
    const foreignImage = await createImageAsset(otherUser.id, "Foreign image");
    const video = await createVideoAsset(user.id);
    const prompt = await createPromptAsset(user.id);
    const app = createTestApp();

    for (const assetId of [foreignImage.id, video.id, prompt.id]) {
      const response = await app.request("/api/moodboards/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Invalid Board", assetIds: [assetId] }),
      });

      expect(response.status).toBe(400);
    }
  });

  it("adds unique images, reorders items, removes items, and duplicates without copying assets", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;
    const first = await createImageAsset(user.id, "First");
    const second = await createImageAsset(user.id, "Second");
    const third = await createImageAsset(user.id, "Third");
    const app = createTestApp();

    const create = await app.request("/api/moodboards/create", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Sequence", assetIds: [first.id] }),
    });
    const created = (await create.json()) as MoodboardDetailJson;

    const add = await app.request("/api/moodboards/add-items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        moodboardId: created.data.id,
        assetIds: [first.id, second.id, third.id],
      }),
    });
    const added = (await add.json()) as MoodboardDetailJson;

    expect(add.status).toBe(200);
    expect(added.data.items.map((item: { assetId: string }) => item.assetId)).toEqual([
      first.id,
      second.id,
      third.id,
    ]);

    const reorderedItems = added.data.items.map((item: { id: string; assetId: string }) => ({
      itemId: item.id,
      sortOrder: item.assetId === third.id ? 0 : item.assetId === first.id ? 1 : 2,
    }));
    const reorder = await app.request("/api/moodboards/reorder-items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ moodboardId: created.data.id, items: reorderedItems }),
    });
    const reordered = (await reorder.json()) as MoodboardDetailJson;

    expect(reorder.status).toBe(200);
    expect(reordered.data.items.map((item: { assetId: string }) => item.assetId)).toEqual([
      third.id,
      first.id,
      second.id,
    ]);

    const secondItem = reordered.data.items.find(
      (item: { assetId: string }) => item.assetId === second.id,
    );
    expect(secondItem).toBeDefined();
    const remove = await app.request("/api/moodboards/remove-items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ moodboardId: created.data.id, itemIds: [secondItem!.id] }),
    });
    const removed = (await remove.json()) as MoodboardDetailJson;

    expect(remove.status).toBe(200);
    expect(removed.data.items.map((item: { assetId: string }) => item.assetId)).toEqual([
      third.id,
      first.id,
    ]);

    const duplicate = await app.request("/api/moodboards/duplicate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ moodboardId: created.data.id, name: "Sequence Copy" }),
    });
    const duplicated = (await duplicate.json()) as MoodboardDetailJson;
    const assetRows = await db.select().from(assets).where(eq(assets.userId, user.id));

    expect(duplicate.status).toBe(201);
    expect(duplicated.data).toMatchObject({ name: "Sequence Copy", imageCount: 2 });
    expect(assetRows).toHaveLength(3);
  });

  it("downloads a direct image URL into the asset library and moodboard", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;
    const [board] = await db
      .insert(moodboards)
      .values({ userId: user.id, name: "Linked references" })
      .returning();
    const r2Service = new MockR2Service();
    const app = createTestApp(r2Service);
    const imageData = await sharp({
      create: {
        width: 64,
        height: 48,
        channels: 4,
        background: { r: 18, g: 18, b: 18, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(imageData, {
          status: 200,
          headers: {
            "content-type": "image/png",
            "content-length": String(imageData.length),
          },
        });
      }),
    );

    const response = await app.request("/api/moodboards/add-from-url", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        moodboardId: board.id,
        url: "https://example.com/references/soft-light.png",
      }),
    });
    const json = (await response.json()) as MoodboardDetailJson;
    const assetRows = await db.select().from(assets).where(eq(assets.userId, user.id));
    const itemRows = await db
      .select()
      .from(moodboardItems)
      .where(eq(moodboardItems.moodboardId, board.id));

    expect(response.status).toBe(201);
    expect(json.data.imageCount).toBe(1);
    expect(json.data.items[0]).toMatchObject({
      image: {
        title: "soft-light.png",
        width: 64,
        height: 48,
      },
    });
    expect(assetRows).toHaveLength(1);
    expect(assetRows[0]).toMatchObject({
      type: "image",
      title: "soft-light.png",
      mimeType: "image/png",
      width: 64,
      height: 48,
    });
    expect(itemRows).toHaveLength(1);
    expect(r2Service.getUploadCalls()).toHaveLength(1);
    expect(r2Service.getUploadCalls()[0].contentType).toBe("image/png");
    expect(r2Service.getUploadCalls()[0].data.equals(imageData)).toBe(true);
  });

  it("serializes final linked-image quota checks after simultaneous downloads", async () => {
    const f = await linkedImageFixture();
    const limit = getPlanEntitlements("free").workspaceStorageLimitBytes;
    await incrementCanvasUpload(f.user.id, limit - f.imageData.length);
    const upload = f.r2Service.upload.bind(f.r2Service);
    let arrived = 0;
    let release!: () => void;
    const bothUploaded = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.spyOn(f.r2Service, "upload").mockImplementation(async (options) => {
      const result = await upload(options);
      if (++arrived === 2) release();
      await bothUploaded;
      return result;
    });
    const responses = await Promise.all([f.add(), f.add()]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 400]);
    expect(await db.select().from(assets)).toHaveLength(1);
    expect(await db.select().from(moodboardItems)).toHaveLength(1);
    expect(await getWorkspaceStorageUsage(f.user.id)).toMatchObject({
      totalBytes: f.imageData.length,
      imageCount: 1,
      workspaceStorageBytes: limit,
    });
    const [stored] = await db.select().from(assets);
    expect(f.r2Service.getDeleteCalls()).toHaveLength(1);
    expect(f.r2Service.getDeleteCalls()).not.toContain(stored.r2Key);
  });

  it("rechecks actual linked-image stored size and preserves the quota rejection contract", async () => {
    const f = await linkedImageFixture();
    const limit = getPlanEntitlements("free").workspaceStorageLimitBytes;
    await incrementCanvasUpload(f.user.id, limit - f.imageData.length);
    const upload = f.r2Service.upload.bind(f.r2Service);
    vi.spyOn(f.r2Service, "upload").mockImplementation(async (options) => ({
      ...(await upload(options)),
      size: f.imageData.length + 1,
    }));
    const response = await f.add();
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { message: "Storage limit exceeded" } });
    expect(await db.select().from(assets)).toHaveLength(0);
    expect(await db.select().from(moodboardItems)).toHaveLength(0);
    expect((await getWorkspaceStorageUsage(f.user.id)).totalBytes).toBe(0);
    expect(f.r2Service.getDeleteCalls()).toEqual([f.r2Service.getUploadCalls()[0].key]);
  });

  it("rolls back linked asset, item, board timestamp and usage in the same transaction", async () => {
    const f = await linkedImageFixture();
    const database = getDb();
    const transaction = database.transaction.bind(database);
    vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) =>
      transaction(async (tx) => {
        await callback(tx);
        throw new Error("Forced rollback");
      }, config),
    );
    expect((await f.add()).status).toBe(500);
    expect(await db.select().from(assets)).toHaveLength(0);
    expect(await db.select().from(moodboardItems)).toHaveLength(0);
    expect((await db.select().from(moodboards))[0].updatedAt).toEqual(f.board.updatedAt);
    expect((await getWorkspaceStorageUsage(f.user.id)).imageCount).toBe(0);
    expect(f.r2Service.getDeleteCalls()).toEqual([f.r2Service.getUploadCalls()[0].key]);
  });

  it("keeps the linked-image quota error when the cleanup lookup is unavailable", async () => {
    const f = await linkedImageFixture();
    const limit = getPlanEntitlements("free").workspaceStorageLimitBytes;
    await incrementCanvasUpload(f.user.id, limit - f.imageData.length);
    const upload = f.r2Service.upload.bind(f.r2Service);
    vi.spyOn(f.r2Service, "upload").mockImplementation(async (options) => ({
      ...(await upload(options)),
      size: f.imageData.length + 1,
    }));
    const database = getDb();
    const transaction = database.transaction.bind(database);
    vi.spyOn(database, "transaction")
      .mockImplementationOnce((callback, config) => transaction(callback, config))
      .mockRejectedValueOnce(new Error("Recovery unavailable"));
    expect((await f.add()).status).toBe(400);
    expect(f.r2Service.getDeleteCalls()).toEqual([]);
    expect(await db.select().from(assets)).toHaveLength(0);
    expect(await db.select().from(moodboardItems)).toHaveLength(0);
  });

  it("does not create a linked asset when its moodboard is deleted during upload", async () => {
    const f = await linkedImageFixture();
    const upload = f.r2Service.upload.bind(f.r2Service);
    vi.spyOn(f.r2Service, "upload").mockImplementation(async (options) => {
      const result = await upload(options);
      await db
        .update(moodboards)
        .set({ deletedAt: new Date() })
        .where(eq(moodboards.id, f.board.id));
      return result;
    });
    expect((await f.add()).status).toBe(404);
    expect(await db.select().from(assets)).toHaveLength(0);
    expect(await db.select().from(moodboardItems)).toHaveLength(0);
    expect((await getWorkspaceStorageUsage(f.user.id)).imageCount).toBe(0);
    expect(f.r2Service.getDeleteCalls()).toEqual([f.r2Service.getUploadCalls()[0].key]);
  });

  it("recovers a committed linked image after acknowledgement loss without deleting its key", async () => {
    const f = await linkedImageFixture();
    const database = getDb();
    const transaction = database.transaction.bind(database);
    vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) => {
      await transaction(callback, config);
      throw new Error("Commit acknowledgement lost");
    });
    const response = await f.add();
    expect(response.status).toBe(201);
    expect(((await response.json()) as MoodboardDetailJson).data.imageCount).toBe(1);
    expect(await db.select().from(assets)).toHaveLength(1);
    expect(await db.select().from(moodboardItems)).toHaveLength(1);
    expect(await getWorkspaceStorageUsage(f.user.id)).toMatchObject({
      totalBytes: f.imageData.length,
      imageCount: 1,
    });
    expect(f.r2Service.getDeleteCalls()).toEqual([]);
  });

  it("retains a linked-image object when commit and reconciliation are both unknown", async () => {
    const f = await linkedImageFixture();
    vi.spyOn(getDb(), "transaction")
      .mockRejectedValueOnce(new Error("Unknown commit"))
      .mockRejectedValueOnce(new Error("Database unavailable"));
    expect((await f.add()).status).toBe(500);
    expect(f.r2Service.getUploadCalls()).toHaveLength(1);
    expect(f.r2Service.getDeleteCalls()).toEqual([]);
  });

  it("rejects image URLs whose host resolves to a private address", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;
    dnsState.addresses = [{ address: "127.0.0.1" }];
    const [board] = await db
      .insert(moodboards)
      .values({ userId: user.id, name: "Linked references" })
      .returning();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const app = createTestApp(new MockR2Service());

    const response = await app.request("/api/moodboards/add-from-url", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        moodboardId: board.id,
        url: "https://public-looking.example/references/soft-light.png",
      }),
    });

    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toContain("Only public image URLs are supported");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("soft-deletes moodboards without deleting underlying assets", async () => {
    const user = await createTestUser();
    sessionState.userId = user.id;
    const image = await createImageAsset(user.id, "Kept image");
    const app = createTestApp();

    const create = await app.request("/api/moodboards/create", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Temporary", assetIds: [image.id] }),
    });
    const created = (await create.json()) as MoodboardDetailJson;

    const response = await app.request("/api/moodboards/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ moodboardId: created.data.id }),
    });
    const list = await app.request("/api/moodboards/list", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    const listed = (await list.json()) as MoodboardListJson;
    const [board] = await db.select().from(moodboards).where(eq(moodboards.id, created.data.id));
    const itemRows = await db
      .select()
      .from(moodboardItems)
      .where(eq(moodboardItems.moodboardId, created.data.id));
    const assetRows = await db.select().from(assets).where(eq(assets.id, image.id));

    expect(response.status).toBe(200);
    expect(listed.data.items).toHaveLength(0);
    expect(board).toBeDefined();
    expect(board!.deletedAt).toBeInstanceOf(Date);
    expect(itemRows).toHaveLength(1);
    expect(assetRows).toHaveLength(1);
  });
});
