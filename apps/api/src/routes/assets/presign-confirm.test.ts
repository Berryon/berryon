import { BERRYON_ACCOUNT_LIMITS } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { aiImages, assetFolderDeleteReceipts, assets, userStorageUsage } from "../../db/schema";
import { incrementCanvasUpload } from "../../lib/storage-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import videoPresignRoute from "../ai-videos/presign";
import { presignRoute } from "./presign";

const sessionState = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () =>
    sessionState.userId ? { user: { id: sessionState.userId } } : null,
  ),
}));

const LIMIT = BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes;
async function fixture() {
  const owner = await createTestUser();
  const project = await createTestProject(owner.id);
  sessionState.userId = owner.id;
  const services = createMockServices();
  const app = new Hono()
    .use("*", servicesMiddleware(services))
    .route("/assets", presignRoute)
    .route("/videos", videoPresignRoute);
  const key = `assets/${owner.id}/upload.png`;
  services.r2Service.setHeadSize(key, 100);
  const confirm = (overrides: Record<string, unknown> = {}) =>
    app.request("/assets/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        key,
        filename: "Original.png",
        contentType: "image/png",
        fileSize: 100,
        width: 20,
        height: 10,
        ...overrides,
      }),
    });
  return { owner, project, services, app, key, confirm };
}

async function usage(userId: string) {
  return getDb().query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, userId) });
}

describe("Asset presign confirm admission", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("presigns and confirms a 100 MiB film by HEAD without buffering the video", async () => {
    const f = await fixture();
    const input = { filename: "film.mp4", fileSize: 100 * 1024 * 1024, contentType: "video/mp4" };
    const read = vi.spyOn(f.services.r2Service, "readBytes");
    const response = await f.app.request("/assets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    expect(response.status).toBe(200);
    const {
      data: { key },
    } = (await response.json()) as { data: { key: string } };
    expect(key.startsWith(`assets/${f.owner.id}/`)).toBe(true);
    f.services.r2Service.setHeadSize(key, input.fileSize);
    expect((await f.confirm({ ...input, key })).status).toBe(201);
    expect(read).not.toHaveBeenCalled();
    expect(await usage(f.owner.id)).toMatchObject({ totalBytes: input.fileSize, videoCount: 1 });
  });

  it.each([
    ["video/mp4", 100],
    ["audio/mpeg", 30],
    ["image/png", 20],
  ] as const)("rejects %s over its limit on presign and confirm", async (contentType, mib) => {
    const f = await fixture();
    const input = { filename: "upload", fileSize: mib * 1024 * 1024 + 1, contentType };
    const response = await f.app.request("/assets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    expect(response.status).toBe(400);
    expect((await f.confirm(input)).status).toBe(400);
  });

  it.each([null, new Date()])(
    "does not resurrect a deleted folder upload (cleanup completed: %s)",
    async (cleanedAt) => {
      const f = await fixture();
      await getDb()
        .insert(assetFolderDeleteReceipts)
        .values({
          folderId: crypto.randomUUID(),
          userId: f.owner.id,
          objectKeys: [f.key],
          folderCount: 1,
          assetCount: 1,
          cleanedAt,
        });
      const head = vi.spyOn(f.services.r2Service, "headObject");
      expect((await f.confirm()).status).toBe(409);
      expect(head).not.toHaveBeenCalled();
      expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
      expect(await getDb().select().from(assets)).toHaveLength(0);
      expect(await usage(f.owner.id)).toBeUndefined();
    },
  );

  it.each(["image", "video"])(
    "replays a confirmed %s at full quota even with a smaller declaration",
    async (type) => {
      const f = await fixture();
      const contentType = type === "video" ? "video/mp4" : "image/png";
      const head = vi.spyOn(f.services.r2Service, "headObject");
      const first = await f.confirm({ contentType });
      expect(first.status).toBe(201);
      const original = await first.json();
      await incrementCanvasUpload(f.owner.id, LIMIT - 100);
      const replay = await f.confirm({
        contentType,
        fileSize: 1,
        filename: "Changed.png",
        width: 1,
      });
      expect(replay.status).toBe(200);
      expect(await replay.json()).toEqual(original);
      expect(head).toHaveBeenCalledTimes(1);
      expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
      expect(await getDb().select().from(assets)).toHaveLength(1);
      expect(await usage(f.owner.id)).toMatchObject({
        totalBytes: 100,
        imageCount: type === "image" ? 1 : 0,
        videoCount: type === "video" ? 1 : 0,
        canvasUploadBytes: LIMIT - 100,
      });
    },
  );

  it("confirms one key concurrently with one identity and one usage increment", async () => {
    const f = await fixture();
    const head = vi.spyOn(f.services.r2Service, "headObject");
    const responses = await Promise.all([f.confirm(), f.confirm()]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(await responses[0].json()).toEqual(await responses[1].json());
    expect(head).toHaveBeenCalledTimes(1);
    expect(await getDb().select().from(assets)).toHaveLength(1);
    expect(await usage(f.owner.id)).toMatchObject({ totalBytes: 100, imageCount: 1 });
  });

  it("serializes library and canvas-video admission against the same remaining quota", async () => {
    const f = await fixture();
    await incrementCanvasUpload(f.owner.id, LIMIT - 100);
    const videoKey = `projects/${f.project.id}/videos/upload.mp4`;
    f.services.r2Service.setHeadSize(videoKey, 100);
    const responses = await Promise.all([
      f.confirm(),
      f.app.request("/videos/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: f.project.id,
          key: videoKey,
          filename: "clip.mp4",
          contentType: "video/mp4",
          fileSize: 100,
          width: 20,
          height: 10,
          duration: 1,
        }),
      }),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 402]);
    const rows = [
      ...(await getDb().select().from(assets)),
      ...(await getDb().select().from(aiImages)),
    ];
    expect(rows).toHaveLength(1);
    const counters = await usage(f.owner.id);
    expect(Number(counters?.totalBytes) + Number(counters?.canvasUploadBytes)).toBe(LIMIT);
    expect(f.services.r2Service.getDeleteCalls()).toHaveLength(1);
    expect(f.services.r2Service.getDeleteCalls()).not.toContain(rows[0].r2Key);
  });

  it("rejects a foreign prefix without inspecting or deleting storage", async () => {
    const f = await fixture();
    const head = vi.spyOn(f.services.r2Service, "headObject");
    expect((await f.confirm({ key: "assets/another-owner/upload.png" })).status).toBe(403);
    expect(head).not.toHaveBeenCalled();
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
  });

  it.each([
    "assets/{owner}/upload/../../projects/project/images/image.png",
    "assets/{owner}/../other/upload.png",
    "assets/{owner}/./upload.png",
    "assets/{owner}/upload//copy.png",
    "assets/{owner}/upload\\..\\other.png",
  ])("rejects unsafe upload key %s without inspecting storage", async (template) => {
    const f = await fixture();
    const key = template.replace("{owner}", f.owner.id);
    const head = vi.spyOn(f.services.r2Service, "headObject").mockImplementation(async () => {
      throw Object.assign(new Error("UnknownError"), { $metadata: { httpStatusCode: 403 } });
    });
    expect((await f.confirm({ key })).status).toBe(403);
    expect(head).not.toHaveBeenCalled();
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect(await getDb().select().from(assets)).toHaveLength(0);
  });

  it.each(["owner", "type"])(
    "rejects an existing key with a different %s without deleting it",
    async (mismatch) => {
      const f = await fixture();
      const foreign = await createTestUser();
      await getDb()
        .insert(assets)
        .values({
          userId: mismatch === "owner" ? foreign.id : f.owner.id,
          type: mismatch === "type" ? "video" : "image",
          title: "Existing",
          r2Key: f.key,
          fileSize: 100,
        });
      const head = vi.spyOn(f.services.r2Service, "headObject");
      expect((await f.confirm({ fileSize: 1 })).status).toBe(409);
      expect(head).not.toHaveBeenCalled();
      expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
      expect(await getDb().select().from(assets)).toHaveLength(1);
    },
  );

  it("does not insert from a HEAD cached before an oversize rejection deletes the key", async () => {
    const f = await fixture();
    let exists = true;
    let entered!: () => void;
    let release!: () => void;
    const firstHead = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let heads = 0;
    vi.spyOn(f.services.r2Service, "headObject").mockImplementation(async () => {
      const result = exists ? { size: 100 } : null;
      if (++heads === 1) {
        entered();
        await gate;
      }
      return result;
    });
    vi.spyOn(f.services.r2Service, "delete").mockImplementation(async () => {
      exists = false;
    });
    const rejected = f.confirm({ fileSize: 1 });
    await firstHead;
    const second = f.confirm();
    release();
    expect((await rejected).status).toBe(400);
    expect((await second).status).toBe(400);
    expect(await getDb().select().from(assets)).toHaveLength(0);
    expect(await usage(f.owner.id)).toBeUndefined();
  });

  it("rolls back the business row and counter together and permits a safe retry", async () => {
    const f = await fixture();
    const database = getDb();
    const transaction = database.transaction.bind(database);
    vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) =>
      transaction(async (tx) => {
        await callback(tx);
        throw new Error("Forced rollback");
      }, config),
    );
    expect((await f.confirm()).status).toBe(500);
    expect(await getDb().select().from(assets)).toHaveLength(0);
    expect(await usage(f.owner.id)).toBeUndefined();
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect((await f.confirm()).status).toBe(201);
    expect(await usage(f.owner.id)).toMatchObject({ totalBytes: 100, imageCount: 1 });
  });

  it("reuses the first asset when the same owner confirms identical content with a new key", async () => {
    const f = await fixture();
    const hash = "a".repeat(64);
    const secondKey = `assets/${f.owner.id}/upload-copy.png`;
    f.services.r2Service.setHeadSize(secondKey, 100);
    const head = vi.spyOn(f.services.r2Service, "headObject");

    const first = await f.confirm({ contentHash: hash });
    expect(first.status).toBe(201);
    const original = (await first.json()) as { data: Record<string, unknown> };
    const duplicate = await f.confirm({ key: secondKey, contentHash: hash });
    expect(duplicate.status).toBe(200);
    expect(await duplicate.json()).toEqual({
      success: true,
      data: { ...original.data, deduplicated: true },
    });

    const rows = await getDb().select().from(assets);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ r2Key: f.key, contentHash: hash });
    // The duplicate bypasses HEAD and cleans up only its own redundant object.
    expect(head).toHaveBeenCalledTimes(1);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([secondKey]);
    expect(await usage(f.owner.id)).toMatchObject({ totalBytes: 100, imageCount: 1 });
  });

  it("keeps separate assets when the content hashes differ", async () => {
    const f = await fixture();
    const secondKey = `assets/${f.owner.id}/upload-other.png`;
    f.services.r2Service.setHeadSize(secondKey, 100);
    const first = await f.confirm({ contentHash: "b".repeat(64) });
    const second = await f.confirm({ key: secondKey, contentHash: "c".repeat(64) });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const rows = await getDb().select().from(assets);
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.contentHash).sort()).toEqual(["b".repeat(64), "c".repeat(64)]);
    expect(await usage(f.owner.id)).toMatchObject({ totalBytes: 200, imageCount: 2 });
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
  });

  it("lets the r2Key replay path win over content-hash dedupe for the same key", async () => {
    const f = await fixture();
    const hash = "d".repeat(64);
    const head = vi.spyOn(f.services.r2Service, "headObject");
    const first = await f.confirm({ contentHash: hash });
    expect(first.status).toBe(201);
    const original = await first.json();

    const replay = await f.confirm({ contentHash: hash, fileSize: 1, filename: "Changed.png" });
    expect(replay.status).toBe(200);
    const replayJson = (await replay.json()) as Record<string, unknown>;
    expect(replayJson).toEqual(original);
    expect("deduplicated" in replayJson).toBe(false);

    expect(head).toHaveBeenCalledTimes(1);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect(await getDb().select().from(assets)).toHaveLength(1);
    expect(await usage(f.owner.id)).toMatchObject({ totalBytes: 100, imageCount: 1 });
  });
});
