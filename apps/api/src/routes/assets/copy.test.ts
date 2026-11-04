import { randomUUID } from "node:crypto";
import type { ApiSuccess, CopyAsset } from "@repo/shared";
import { BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, getDb } from "../../db";
import {
  aiImages,
  assetCopyReceipts,
  assetFolders,
  assets,
  userStorageUsage,
} from "../../db/schema";
import * as storageService from "../../lib/storage-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";
import { copyRoute } from "./copy";
import { crudRoute } from "./crud";

const sessionState = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () =>
    sessionState.userId ? { user: { id: sessionState.userId } } : null,
  ),
}));

const MEDIA = {
  image: { extension: "png", mimeType: "image/png", width: 1280, height: 720, duration: null },
  video: { extension: "mp4", mimeType: "video/mp4", width: 1280, height: 720, duration: 5 },
  audio: { extension: "mp3", mimeType: "audio/mpeg", width: null, height: null, duration: 12 },
  prompt: { extension: "txt", mimeType: "image/png", width: 1280, height: 720, duration: null },
} as const;

async function fixture(type: "image" | "video" | "audio" | "prompt" = "image", bytes = 1024) {
  const owner = await createTestUser();
  const foreign = await createTestUser();
  const [sourceFolder, target, foreignFolder] = await db
    .insert(assetFolders)
    .values([
      { userId: owner.id, name: "Source" },
      { userId: owner.id, name: "Target" },
      { userId: foreign.id, name: "Foreign" },
    ])
    .returning();
  const media = MEDIA[type];
  const sourceKey = `assets/${owner.id}/source.${media.extension}`;
  const [source] = await db
    .insert(assets)
    .values({
      userId: owner.id,
      folderId: sourceFolder.id,
      type,
      title: "Original name",
      fileSize: bytes,
      r2Key: type === "prompt" ? null : sourceKey,
      r2Url: type === "prompt" ? null : `https://img.berryon.art/${sourceKey}`,
      thumbnailR2Key: `assets/${owner.id}/source-thumb.png`,
      thumbnailR2Url: `https://img.berryon.art/assets/${owner.id}/source-thumb.png`,
      mimeType: media.mimeType,
      width: media.width,
      height: media.height,
      duration: media.duration,
      content: type === "prompt" ? "Prompt text" : null,
    })
    .returning();
  const services = createMockServices();
  services.r2Service.setHeadSize(sourceKey, bytes);
  const physicalCopy = async (from: string, to: string) => {
    const head = await services.r2Service.headObject(from);
    if (!head) throw new Error("Source object not found");
    services.r2Service.setHeadSize(to, head.size);
    return `https://img.berryon.art/${to}`;
  };
  const copies = vi.spyOn(services.r2Service, "copyObject").mockImplementation(physicalCopy);
  const app = new Hono()
    .use("*", servicesMiddleware(services))
    .route("/assets", copyRoute)
    .route("/assets", crudRoute);
  const input: CopyAsset = { assetId: source.id, folderId: target.id, copyId: randomUUID() };
  const copy = (body = input) =>
    app.request("/assets/copy", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const remove = (assetId: string) =>
    app.request("/assets/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ assetIds: [assetId] }),
    });
  sessionState.userId = owner.id;
  return {
    owner,
    foreign,
    source,
    sourceKey,
    target,
    foreignFolder,
    services,
    copies,
    physicalCopy,
    input,
    copy,
    remove,
  };
}

async function copied(response: Response) {
  const json = (await response.json()) as ApiSuccess<typeof assets.$inferSelect>;
  expect(json.success).toBe(true);
  return json.data;
}

function twoCopiesTogether(f: Awaited<ReturnType<typeof fixture>>) {
  let release!: () => void;
  const gate = new Promise<void>((done) => {
    release = done;
  });
  let arrivals = 0;
  f.copies.mockImplementation(async (from, to) => {
    const url = await f.physicalCopy(from, to);
    if (++arrivals === 2) release();
    await gate;
    return url;
  });
}

describe("POST /assets/copy", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(["image", "video"] as const)(
    "copies %s independently, preserving its name and source",
    async (type) => {
      const f = await fixture(type);
      const response = await f.copy();
      expect(response.status).toBe(201);
      const asset = await copied(response);
      expect(asset).toMatchObject({
        id: f.input.copyId,
        type,
        title: f.source.title,
        folderId: f.target.id,
        mimeType: f.source.mimeType,
        width: 1280,
        height: 720,
        duration: f.source.duration,
        fileSize: 1024,
        thumbnailR2Key: null,
        thumbnailR2Url: null,
      });
      expect(asset.r2Key).toContain(`/copies/${f.source.id}/${f.target.id}/${f.input.copyId}/`);
      expect(asset.r2Key).not.toBe(f.source.r2Key);
      expect(f.copies).toHaveBeenCalledTimes(1);
      expect(await db.query.assets.findFirst({ where: eq(assets.id, f.source.id) })).toEqual(
        f.source,
      );
      expect(await db.select().from(aiImages)).toHaveLength(0);
      expect(
        await db.query.userStorageUsage.findFirst({
          where: eq(userStorageUsage.userId, f.owner.id),
        }),
      ).toMatchObject({
        totalBytes: 1024,
        imageCount: type === "image" ? 1 : 0,
        videoCount: type === "video" ? 1 : 0,
      });
      expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
      expect(
        await db.query.assetCopyReceipts.findFirst({
          where: eq(assetCopyReceipts.copyId, f.input.copyId),
        }),
      ).toMatchObject({
        copyId: f.input.copyId,
        userId: f.owner.id,
        sourceAssetId: f.source.id,
        folderId: f.target.id,
      });
    },
  );

  it("copies audio media, preserving its stored object metadata and bytes", async () => {
    const f = await fixture("audio");
    const response = await f.copy();
    expect(response.status).toBe(201);
    const asset = await copied(response);
    expect(asset).toMatchObject({
      id: f.input.copyId,
      type: "audio",
      title: f.source.title,
      folderId: f.target.id,
      mimeType: "audio/mpeg",
      width: null,
      height: null,
      duration: 12,
      fileSize: 1024,
      thumbnailR2Key: null,
      thumbnailR2Url: null,
    });
    expect(asset.r2Key).toContain(`/copies/${f.source.id}/${f.target.id}/${f.input.copyId}/`);
    expect(asset.r2Key).toMatch(/\.mp3$/);
    expect(asset.r2Key).not.toBe(f.source.r2Key);
    expect(f.copies).toHaveBeenCalledTimes(1);
    expect(f.copies).toHaveBeenCalledWith(f.sourceKey, asset.r2Key);
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: 1024, imageCount: 0, videoCount: 0, promptCount: 0 });
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
  });

  it("uses the root destination and actual copied object size", async () => {
    const f = await fixture();
    f.services.r2Service.setHeadSize(f.sourceKey, 2048);
    const response = await f.copy({ ...f.input, folderId: null });
    expect(response.status).toBe(201);
    expect(await copied(response)).toMatchObject({ folderId: null, fileSize: 2048 });
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: 2048 });
  });

  it("concurrent retries create one receipt and clean only the losing attempt", async () => {
    const f = await fixture();
    twoCopiesTogether(f);
    const responses = await Promise.all([f.copy(), f.copy()]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 201]);
    const [first, second] = await Promise.all(responses.map(copied));
    expect(first.id).toBe(second.id);
    expect(first.r2Key).toBe(second.r2Key);
    const keys = f.copies.mock.calls.map((call) => call[1]);
    expect(new Set(keys).size).toBe(2);
    expect(f.services.r2Service.getDeleteCalls()).toEqual(
      keys.filter((key) => key !== first.r2Key),
    );
    expect(await db.select().from(assets)).toHaveLength(2);
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: 1024, imageCount: 1 });
    await db.delete(assets).where(eq(assets.id, f.source.id));
    const retry = await f.copy();
    expect(retry.status).toBe(200);
    expect((await copied(retry)).id).toBe(first.id);
    expect(f.copies).toHaveBeenCalledTimes(2);
  });

  it.each(["source", "target", "owner"])(
    "rejects reusing a receipt across %s identities",
    async (change) => {
      const f = await fixture();
      expect((await f.copy()).status).toBe(201);
      const input = { ...f.input };
      if (change === "source") input.assetId = randomUUID();
      if (change === "target") input.folderId = null;
      if (change === "owner") sessionState.userId = f.foreign.id;
      expect((await f.copy(input)).status).toBe(409);
      expect(f.copies).toHaveBeenCalledTimes(1);
      expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    },
  );

  it.each(["same", "source", "target"])(
    "retains the operation binding after deletion and refuses %s-payload reuse",
    async (change) => {
      const f = await fixture();
      expect((await f.copy()).status).toBe(201);
      expect((await f.remove(f.input.copyId)).status).toBe(200);
      const input = { ...f.input };
      if (change === "source") input.assetId = randomUUID();
      if (change === "target") input.folderId = null;
      expect((await f.copy(input)).status).toBe(409);
      expect(
        await db.query.assets.findFirst({ where: eq(assets.id, f.input.copyId) }),
      ).toBeUndefined();
      expect(
        await db.query.assetCopyReceipts.findFirst({
          where: eq(assetCopyReceipts.copyId, f.input.copyId),
        }),
      ).toMatchObject({
        userId: f.owner.id,
        sourceAssetId: f.source.id,
        folderId: f.target.id,
      });
      expect(f.copies).toHaveBeenCalledTimes(1);
      expect(
        await db.query.userStorageUsage.findFirst({
          where: eq(userStorageUsage.userId, f.owner.id),
        }),
      ).toMatchObject({ totalBytes: 0, imageCount: 0 });
    },
  );

  it("keeps the original destination binding when the folder is deleted", async () => {
    const f = await fixture();
    expect((await f.copy()).status).toBe(201);
    await db.delete(assetFolders).where(eq(assetFolders.id, f.target.id));
    const replay = await f.copy();
    expect(replay.status).toBe(200);
    expect((await copied(replay)).folderId).toBeNull();
    expect(
      await db.query.assetCopyReceipts.findFirst({
        where: eq(assetCopyReceipts.copyId, f.input.copyId),
      }),
    ).toMatchObject({ folderId: f.target.id });
    expect(f.copies).toHaveBeenCalledTimes(1);
  });

  it("cannot resurrect a winner deleted while another attempt's physical copy is in flight", async () => {
    const f = await fixture();
    let release!: () => void;
    let reached!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const started = new Promise<void>((resolve) => {
      reached = resolve;
    });
    let first = true;
    f.copies.mockImplementation(async (from, to) => {
      const url = await f.physicalCopy(from, to);
      if (first) {
        first = false;
        reached();
        await gate;
      }
      return url;
    });
    const stale = f.copy();
    await started;
    const winner = await f.copy();
    expect(winner.status).toBe(201);
    const saved = await copied(winner);
    expect((await f.remove(saved.id)).status).toBe(200);
    release();
    expect((await stale).status).toBe(409);
    expect(await db.select().from(assets)).toHaveLength(1);
    expect(await db.select().from(assetCopyReceipts)).toHaveLength(1);
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: 0, imageCount: 0 });
    expect(f.services.r2Service.getDeleteCalls().sort()).toEqual(
      f.copies.mock.calls.map((call) => call[1]).sort(),
    );
    expect(f.services.r2Service.getDeleteCalls()).not.toContain(f.sourceKey);
  });

  it("concurrent destinations cannot reuse one copy ID or overwrite the winner", async () => {
    const f = await fixture();
    twoCopiesTogether(f);
    const responses = await Promise.all([f.copy(), f.copy({ ...f.input, folderId: null })]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    const winner = await copied(responses.find((response) => response.status === 201)!);
    expect(await db.select().from(assets)).toHaveLength(2);
    expect(f.services.r2Service.getDeleteCalls()).toEqual(
      f.copies.mock.calls.map((call) => call[1]).filter((key) => key !== winner.r2Key),
    );
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: 1024, imageCount: 1 });
  });

  it.each(["foreign source", "missing source", "foreign folder", "missing folder"])(
    "rejects %s before physical copying",
    async (kind) => {
      const f = await fixture();
      const input = { ...f.input };
      if (kind === "foreign source") sessionState.userId = f.foreign.id;
      if (kind === "missing source") input.assetId = randomUUID();
      if (kind === "foreign folder") input.folderId = f.foreignFolder.id;
      if (kind === "missing folder") input.folderId = randomUUID();
      expect((await f.copy(input)).status).toBe(404);
      expect(f.copies).not.toHaveBeenCalled();
      expect(await db.select().from(assets)).toHaveLength(1);
      expect(await db.select().from(userStorageUsage)).toHaveLength(0);
    },
  );

  it("rejects prompt assets and missing sessions", async () => {
    const f = await fixture("prompt");
    expect((await f.copy()).status).toBe(400);
    sessionState.userId = null;
    expect((await f.copy()).status).toBe(401);
    expect(f.copies).not.toHaveBeenCalled();
  });

  it("returns a concurrent matching receipt when it fills quota after the initial lookup misses", async () => {
    const f = await fixture();
    const limit = BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free;
    await db.insert(userStorageUsage).values({ userId: f.owner.id, totalBytes: limit - 1024 });
    const checkQuota = storageService.checkWorkspaceStorageQuota;
    let winnerId: string | undefined;
    vi.spyOn(storageService, "checkWorkspaceStorageQuota").mockImplementationOnce(
      async (ownerId, bytes, tx) => {
        const winner = await f.copy();
        expect(winner.status).toBe(201);
        winnerId = (await copied(winner)).id;
        const quota = await checkQuota(ownerId, bytes, tx);
        expect(quota.allowed).toBe(false);
        return quota;
      },
    );
    const response = await f.copy();
    expect(response.status).toBe(200);
    expect((await copied(response)).id).toBe(winnerId);
    expect(f.copies).toHaveBeenCalledTimes(1);
    expect(await db.select().from(assets)).toHaveLength(2);
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: limit, imageCount: 1 });
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
  });

  it("serializes distinct copy receipts when quota permits only one", async () => {
    const f = await fixture();
    const limit = BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free;
    await db.insert(userStorageUsage).values({ userId: f.owner.id, totalBytes: limit - 1024 });
    twoCopiesTogether(f);
    const responses = await Promise.all([f.copy(), f.copy({ ...f.input, copyId: randomUUID() })]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 402]);
    expect(await db.select().from(assets)).toHaveLength(2);
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: limit, imageCount: 1 });
    expect(f.services.r2Service.getDeleteCalls()).toHaveLength(1);
    expect(f.services.r2Service.getDeleteCalls()).not.toContain(f.sourceKey);
  });

  it("cleans a physical copy when its destination disappears before commit", async () => {
    const f = await fixture();
    f.copies.mockImplementation(async (from, to) => {
      const url = await f.physicalCopy(from, to);
      await db.delete(assetFolders).where(eq(assetFolders.id, f.target.id));
      return url;
    });
    expect((await f.copy()).status).toBe(404);
    expect(await db.select().from(assets)).toHaveLength(1);
    expect(await db.select().from(userStorageUsage)).toHaveLength(0);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([f.copies.mock.calls[0][1]]);
  });

  it("cleans its own object after a copy response fails without touching the source", async () => {
    const f = await fixture();
    f.copies.mockImplementation(async (from, to) => {
      await f.physicalCopy(from, to);
      throw new Error("R2 acknowledgement lost");
    });
    expect((await f.copy()).status).toBe(500);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, f.source.id) })).toEqual(
      f.source,
    );
    expect(await db.select().from(assets)).toHaveLength(1);
    expect(await db.select().from(userStorageUsage)).toHaveLength(0);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([f.copies.mock.calls[0][1]]);
  });

  it("rolls back asset and usage together and cleans only its new key", async () => {
    const f = await fixture();
    const database = getDb();
    const transaction = database.transaction.bind(database);
    vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) =>
      transaction(async (tx) => {
        await callback(tx);
        throw new Error("Forced rollback");
      }, config),
    );
    expect((await f.copy()).status).toBe(500);
    expect(await db.select().from(assets)).toHaveLength(1);
    expect(await db.select().from(userStorageUsage)).toHaveLength(0);
    expect(await db.select().from(assetCopyReceipts)).toHaveLength(0);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([f.copies.mock.calls[0][1]]);
  });

  it("reconciles a lost commit acknowledgement without deleting its committed object", async () => {
    const f = await fixture();
    const database = getDb();
    const transaction = database.transaction.bind(database);
    vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) => {
      await transaction(callback, config);
      throw new Error("Commit acknowledgement lost");
    });
    const response = await f.copy();
    expect(response.status).toBe(200);
    expect((await copied(response)).id).toBe(f.input.copyId);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: 1024, imageCount: 1 });
  });

  it("retains the attempt when commit and reconciliation cannot establish an outcome", async () => {
    const f = await fixture();
    vi.spyOn(getDb(), "transaction")
      .mockRejectedValueOnce(new Error("Unknown commit"))
      .mockRejectedValueOnce(new Error("Database unavailable"));
    expect((await f.copy()).status).toBe(500);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect(await db.select().from(assets)).toHaveLength(1);
  });
});
