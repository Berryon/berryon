import { randomUUID } from "node:crypto";
import { type ApiSuccess, BERRYON_ACCOUNT_LIMITS, type CopyFolder } from "@repo/shared";
import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, getDb } from "../../db";
import {
  assetFolderCopyReceipts,
  assetFolderDeleteReceipts,
  assetFolders,
  assets,
  userStorageUsage,
} from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";
import { folderCopyRoute } from "./folder-copy";

const sessionState = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () =>
    sessionState.userId ? { user: { id: sessionState.userId } } : null,
  ),
}));

type Result = { folder: typeof assetFolders.$inferSelect; folderCount: number; assetCount: number };

async function fixture() {
  const owner = await createTestUser();
  const foreign = await createTestUser();
  const [source, target, foreignFolder] = await db
    .insert(assetFolders)
    .values([
      { userId: owner.id, name: "Source", sortOrder: 3 },
      { userId: owner.id, name: "Target" },
      { userId: foreign.id, name: "Foreign" },
    ])
    .returning();
  const [child] = await db
    .insert(assetFolders)
    .values({ userId: owner.id, name: "Child", parentId: source.id, sortOrder: 5 })
    .returning();
  const [image, video, audio, prompt] = await db
    .insert(assets)
    .values([
      {
        userId: owner.id,
        folderId: source.id,
        title: "Image",
        type: "image",
        fileSize: 10,
        r2Key: `assets/${owner.id}/image.png`,
        r2Url: "https://img.berryon.ai/image.png",
        thumbnailR2Key: `assets/${owner.id}/thumb.png`,
        thumbnailR2Url: "https://img.berryon.ai/thumb.png",
        width: 1280,
        height: 720,
        mimeType: "image/png",
        sourceAiImageId: randomUUID(),
      },
      {
        userId: owner.id,
        folderId: child.id,
        title: "Video",
        type: "video",
        fileSize: 20,
        r2Key: `assets/${owner.id}/video.mp4`,
        r2Url: "https://img.berryon.ai/video.mp4",
        width: 320,
        height: 180,
        duration: 5,
        mimeType: "video/mp4",
      },
      {
        userId: owner.id,
        folderId: child.id,
        title: "Audio",
        type: "audio",
        fileSize: 30,
        r2Key: `assets/${owner.id}/voice.mp3`,
        r2Url: "https://img.berryon.ai/voice.mp3",
        duration: 12,
        mimeType: "audio/mpeg",
      },
      {
        userId: owner.id,
        folderId: child.id,
        title: "Prompt",
        type: "prompt",
        content: "Prompt text",
        fileSize: 11,
      },
    ])
    .returning();
  const services = createMockServices();
  services.r2Service.setHeadSize(image.r2Key!, image.fileSize);
  services.r2Service.setHeadSize(video.r2Key!, video.fileSize);
  services.r2Service.setHeadSize(audio.r2Key!, audio.fileSize);
  const physicalCopy = async (from: string, to: string) => {
    const head = await services.r2Service.headObject(from);
    if (!head) throw new Error("Source object not found");
    services.r2Service.setHeadSize(to, head.size);
    return `https://img.berryon.ai/${to}`;
  };
  const copies = vi.spyOn(services.r2Service, "copyObject").mockImplementation(physicalCopy);
  const app = new Hono().use("*", servicesMiddleware(services)).route("/folders", folderCopyRoute);
  const input: CopyFolder = { folderId: source.id, parentId: target.id, copyId: randomUUID() };
  const copy = (body: object = input) =>
    app.request("/folders/copy", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  sessionState.userId = owner.id;
  return {
    owner,
    foreign,
    source,
    target,
    foreignFolder,
    child,
    image,
    video,
    audio,
    prompt,
    services,
    copies,
    physicalCopy,
    input,
    copy,
  };
}

async function result(response: Response) {
  const json = (await response.json()) as ApiSuccess<Result>;
  expect(json.success).toBe(true);
  return json.data;
}

async function unchanged(f: Awaited<ReturnType<typeof fixture>>) {
  expect(await db.select().from(assetFolders)).toHaveLength(4);
  expect(await db.select().from(assets)).toHaveLength(4);
  expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(0);
  expect(await db.select().from(userStorageUsage)).toHaveLength(0);
  expect(await db.query.assets.findFirst({ where: eq(assets.id, f.image.id) })).toEqual(f.image);
}

function beforeCommit(f: Awaited<ReturnType<typeof fixture>>, action: () => Promise<void>) {
  let count = 0;
  f.copies.mockImplementation(async (from, to) => {
    const url = await f.physicalCopy(from, to);
    if (++count === 2) await action();
    return url;
  });
}

function together(f: Awaited<ReturnType<typeof fixture>>) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const seenAttempts = new Set<string>();
  f.copies.mockImplementation(async (from, to) => {
    const url = await f.physicalCopy(from, to);
    const attemptPrefix = to.slice(0, to.lastIndexOf("/"));
    seenAttempts.add(attemptPrefix);
    if (seenAttempts.size >= 2) {
      release();
    } else {
      await gate;
    }
    return url;
  });
}

describe("POST /assets/folders/copy", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("copies a mixed nested tree independently, with metadata, accounting, and immutable receipt", async () => {
    const f = await fixture();
    const response = await f.copy();
    expect(response.status).toBe(201);
    const copied = await result(response);
    expect(copied).toMatchObject({
      folderCount: 2,
      assetCount: 4,
      folder: { id: f.input.copyId, name: f.source.name, parentId: f.target.id, sortOrder: 3 },
    });
    const [child] = await db
      .select()
      .from(assetFolders)
      .where(eq(assetFolders.parentId, copied.folder.id));
    expect(child).toMatchObject({ name: f.child.name, sortOrder: 5 });
    const copiedAssets = await db
      .select()
      .from(assets)
      .where(inArray(assets.folderId, [copied.folder.id, child.id]));
    expect(copiedAssets).toHaveLength(4);
    for (const original of [f.image, f.video, f.audio, f.prompt]) {
      const asset = copiedAssets.find(({ title }) => title === original.title)!;
      expect(asset.id).not.toBe(original.id);
      expect(asset).toMatchObject({
        userId: f.owner.id,
        folderId: original.folderId === f.source.id ? copied.folder.id : child.id,
        title: original.title,
        type: original.type,
        content: original.content,
        fileSize: original.fileSize,
        mimeType: original.mimeType,
        width: original.width,
        height: original.height,
        duration: original.duration,
        sourceAiImageId: original.sourceAiImageId,
        thumbnailR2Key: null,
        thumbnailR2Url: null,
      });
      if (original.type === "prompt") expect(asset.r2Key).toBeNull();
      else {
        expect(asset.r2Key).toContain(`/folder-copies/${f.input.copyId}/`);
        expect(asset.r2Key).not.toBe(original.r2Key);
        expect(asset.r2Url).toBe(`https://img.berryon.ai/${asset.r2Key}`);
      }
      expect(await db.query.assets.findFirst({ where: eq(assets.id, original.id) })).toEqual(
        original,
      );
    }
    expect(
      await db.query.assetFolders.findFirst({ where: eq(assetFolders.id, f.source.id) }),
    ).toEqual(f.source);
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: 71, imageCount: 1, videoCount: 1, promptCount: 1 });
    expect(
      await db.query.assetFolderCopyReceipts.findFirst({
        where: eq(assetFolderCopyReceipts.copyId, f.input.copyId),
      }),
    ).toMatchObject({
      userId: f.owner.id,
      sourceFolderId: f.source.id,
      parentId: f.target.id,
      folderCount: 2,
      assetCount: 4,
    });
    expect(f.copies).toHaveBeenCalledTimes(3);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
  });

  it("supports a root destination and accounts actual copied media sizes", async () => {
    const f = await fixture();
    f.services.r2Service.setHeadSize(f.image.r2Key!, 15);
    const response = await f.copy({ ...f.input, parentId: null });
    expect(response.status).toBe(201);
    expect((await result(response)).folder.parentId).toBeNull();
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: 76 });
  });

  it("copies a large tree across folder and asset insert batches without truncation", async () => {
    const f = await fixture();
    const branches = await db
      .insert(assetFolders)
      .values(
        Array.from({ length: 1001 }, (_, index) => ({
          userId: f.owner.id,
          parentId: f.source.id,
          name: `Branch ${index}`,
        })),
      )
      .returning();
    const prompts = Array.from({ length: 1001 }, (_, index) => ({
      userId: f.owner.id,
      folderId: branches[index % branches.length].id,
      type: "prompt",
      title: `Large prompt ${index}`,
      content: "x",
      fileSize: 1,
    }));
    await db.insert(assets).values(prompts);
    const response = await f.copy();
    expect(response.status).toBe(201);
    const copied = await result(response);
    expect(copied).toMatchObject({ folderCount: 1003, assetCount: 1005 });
    const children = await db
      .select()
      .from(assetFolders)
      .where(eq(assetFolders.parentId, copied.folder.id));
    expect(children).toHaveLength(1002);
    expect(children.map(({ name }) => name).sort()).toEqual(
      [f.child.name, ...branches.map(({ name }) => name)].sort(),
    );
    const members = await db
      .select()
      .from(assets)
      .where(inArray(assets.folderId, [copied.folder.id, ...children.map(({ id }) => id)]));
    expect(members).toHaveLength(1005);
    expect(members.map(({ title }) => title).sort()).toEqual(
      [
        f.image.title,
        f.video.title,
        f.audio.title,
        f.prompt.title,
        ...prompts.map(({ title }) => title),
      ].sort(),
    );
    expect(
      await db.query.assetFolderCopyReceipts.findFirst({
        where: eq(assetFolderCopyReceipts.copyId, f.input.copyId),
      }),
    ).toMatchObject({ folderCount: 1003, assetCount: 1005 });
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: 1072, imageCount: 1, videoCount: 1, promptCount: 1002 });
    expect(f.copies).toHaveBeenCalledTimes(3);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
  });

  it.each(["empty", "prompt"])(
    "copies an %s tree without requiring object storage",
    async (kind) => {
      const f = await fixture();
      await db
        .delete(assets)
        .where(
          inArray(
            assets.id,
            kind === "empty"
              ? [f.image.id, f.video.id, f.audio.id, f.prompt.id]
              : [f.image.id, f.video.id, f.audio.id],
          ),
        );
      vi.spyOn(f.services.r2Service, "isConfigured").mockReturnValue(false);
      const response = await f.copy();
      expect(response.status).toBe(201);
      expect(await result(response)).toMatchObject({
        folderCount: 2,
        assetCount: kind === "empty" ? 0 : 1,
      });
      expect(f.copies).not.toHaveBeenCalled();
    },
  );

  it("replays before source, target, quota, or storage checks", async () => {
    const f = await fixture();
    expect((await f.copy()).status).toBe(201);
    await db
      .delete(assetFolders)
      .where(inArray(assetFolders.id, [f.source.id, f.child.id, f.target.id]));
    await db
      .update(userStorageUsage)
      .set({ totalBytes: BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes })
      .where(eq(userStorageUsage.userId, f.owner.id));
    vi.spyOn(f.services.r2Service, "isConfigured").mockReturnValue(false);
    const response = await f.copy();
    expect(response.status).toBe(200);
    expect(await result(response)).toMatchObject({
      folder: { id: f.input.copyId },
      folderCount: 2,
      assetCount: 4,
    });
    expect(f.copies).toHaveBeenCalledTimes(3);
  });

  it.each(["source", "target", "owner"])(
    "rejects replay with a changed %s identity",
    async (change) => {
      const f = await fixture();
      expect((await f.copy()).status).toBe(201);
      const input = { ...f.input };
      if (change === "source") input.folderId = randomUUID();
      if (change === "target") input.parentId = null;
      if (change === "owner") sessionState.userId = f.foreign.id;
      const conflict = await f.copy(input);
      expect(conflict.status).toBe(409);
      expect(await conflict.json()).toMatchObject({ error: { code: "CONFLICT" } });
      expect(f.copies).toHaveBeenCalledTimes(3);
      expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    },
  );

  it("retains a deleted copy's binding and never resurrects its root", async () => {
    const f = await fixture();
    expect((await f.copy()).status).toBe(201);
    await db.delete(assetFolders).where(eq(assetFolders.id, f.input.copyId));
    const response = await f.copy();
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "COPY_RESULT_DELETED" } });
    expect(
      await db.query.assetFolderCopyReceipts.findFirst({
        where: eq(assetFolderCopyReceipts.copyId, f.input.copyId),
      }),
    ).toBeDefined();
    expect(
      await db.query.assetFolders.findFirst({ where: eq(assetFolders.id, f.input.copyId) }),
    ).toBeUndefined();
    expect(f.copies).toHaveBeenCalledTimes(3);
  });

  it.each(["owned", "foreign", "deleted"])(
    "rejects a copy ID occupied by an %s folder or deletion tombstone",
    async (kind) => {
      const f = await fixture();
      const copyId = kind === "owned" ? f.target.id : f.foreignFolder.id;
      if (kind === "deleted") {
        await db.delete(assetFolders).where(eq(assetFolders.id, copyId));
        await db.insert(assetFolderDeleteReceipts).values({
          folderId: copyId,
          userId: f.foreign.id,
          objectKeys: [],
          folderCount: 1,
          assetCount: 0,
        });
      }
      expect((await f.copy({ ...f.input, copyId })).status).toBe(409);
      expect(f.copies).not.toHaveBeenCalled();
      expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(0);
    },
  );

  it.each(["source", "parent"])("rejects a foreign or missing %s", async (kind) => {
    const f = await fixture();
    for (const id of [f.foreignFolder.id, randomUUID()]) {
      const input = kind === "source" ? { ...f.input, folderId: id } : { ...f.input, parentId: id };
      expect((await f.copy(input)).status).toBe(404);
    }
    expect(f.copies).not.toHaveBeenCalled();
    await unchanged(f);
  });

  it.each(["self", "descendant"])("rejects a %s target", async (kind) => {
    const f = await fixture();
    expect(
      (await f.copy({ ...f.input, parentId: kind === "self" ? f.source.id : f.child.id })).status,
    ).toBe(400);
    expect(f.copies).not.toHaveBeenCalled();
    await unchanged(f);
  });

  it("rejects a truly unknown stored type but accepts audio media", async () => {
    const f = await fixture();
    await db.update(assets).set({ type: "model" }).where(eq(assets.id, f.image.id));
    expect((await f.copy()).status).toBe(400);
    expect((await f.copy({ ...f.input, copyId: "retry" })).status).toBe(400);
    expect((await f.copy({ folderId: f.source.id, copyId: f.input.copyId })).status).toBe(400);
    expect(f.copies).not.toHaveBeenCalled();

    // Audio is a metered media type: it must pass the type check but still require stored media.
    await db.update(assets).set({ type: "audio", r2Key: null }).where(eq(assets.id, f.image.id));
    expect((await f.copy()).status).toBe(400);
    const audioOnlyKey = `assets/${f.owner.id}/audio-only.mp3`;
    await db.update(assets).set({ r2Key: audioOnlyKey }).where(eq(assets.id, f.image.id));
    f.services.r2Service.setHeadSize(audioOnlyKey, 10);
    expect((await f.copy()).status).toBe(201);
    expect(f.copies).toHaveBeenCalled();
  });

  it("copies a pure audio folder with its stored object and metadata", async () => {
    const f = await fixture();
    await db.delete(assets).where(inArray(assets.id, [f.image.id, f.video.id, f.prompt.id]));
    f.services.r2Service.setHeadSize(f.audio.r2Key!, 33);
    const response = await f.copy();
    expect(response.status).toBe(201);
    expect(await result(response)).toMatchObject({
      folderCount: 2,
      assetCount: 1,
    });
    const copiedRows = await db.select().from(assets);
    const copied = copiedRows.find(({ id }) => id !== f.audio.id)!;
    expect(copied).toMatchObject({
      type: "audio",
      title: f.audio.title,
      mimeType: f.audio.mimeType,
      duration: f.audio.duration,
      fileSize: 33,
      thumbnailR2Key: null,
      r2Url: expect.stringContaining(`/folder-copies/${f.input.copyId}/`),
    });
    expect(copied.r2Key).not.toBe(f.audio.r2Key);
    expect(f.copies).toHaveBeenCalledTimes(1);
    expect(f.copies).toHaveBeenCalledWith(f.audio.r2Key, copied.r2Key);
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: 33, imageCount: 0, videoCount: 0, promptCount: 0 });
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
  });

  it("requires authentication and configured media storage", async () => {
    const f = await fixture();
    sessionState.userId = null;
    expect((await f.copy()).status).toBe(401);
    sessionState.userId = f.owner.id;
    vi.spyOn(f.services.r2Service, "isConfigured").mockReturnValue(false);
    expect((await f.copy()).status).toBe(503);
    await unchanged(f);
  });

  it("rejects insufficient quota before making physical copies", async () => {
    const f = await fixture();
    const limit = BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes;
    await db.insert(userStorageUsage).values({ userId: f.owner.id, totalBytes: limit - 40 });
    expect((await f.copy()).status).toBe(402);
    expect(f.copies).not.toHaveBeenCalled();
    expect(await db.select().from(assetFolders)).toHaveLength(4);
    expect(await db.select().from(assets)).toHaveLength(4);
    expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(0);
  });

  it("rechecks actual sizes against quota and cleans the whole failed attempt", async () => {
    const f = await fixture();
    const limit = BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes;
    await db.insert(userStorageUsage).values({ userId: f.owner.id, totalBytes: limit - 71 });
    f.services.r2Service.setHeadSize(f.image.r2Key!, 100);
    expect((await f.copy()).status).toBe(402);
    expect(await db.select().from(assetFolders)).toHaveLength(4);
    expect(await db.select().from(assets)).toHaveLength(4);
    expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(0);
    expect(f.services.r2Service.getDeleteCalls().sort()).toEqual(
      f.copies.mock.calls.map(([, key]) => key).sort(),
    );
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: limit - 71 });
  });

  it("exposes no partial tree if the second physical copy fails", async () => {
    const f = await fixture();
    f.copies.mockImplementationOnce(f.physicalCopy).mockImplementationOnce(async (from, to) => {
      await f.physicalCopy(from, to);
      throw new Error("R2 acknowledgement lost");
    });
    expect((await f.copy()).status).toBe(500);
    await unchanged(f);
    expect(f.services.r2Service.getDeleteCalls().sort()).toEqual(
      f.copies.mock.calls.map(([, key]) => key).sort(),
    );
  });

  it.each([
    "folder metadata",
    "asset metadata",
    "membership",
    "new member",
    "removed member",
    "source deletion",
  ])("rejects a changed source snapshot: %s", async (change) => {
    const f = await fixture();
    beforeCommit(f, async () => {
      if (change === "folder metadata")
        await db
          .update(assetFolders)
          .set({ name: "Changed" })
          .where(eq(assetFolders.id, f.child.id));
      if (change === "asset metadata")
        await db
          .update(assets)
          .set({ content: "Changed metadata" })
          .where(eq(assets.id, f.prompt.id));
      if (change === "membership")
        await db.update(assets).set({ folderId: f.target.id }).where(eq(assets.id, f.prompt.id));
      if (change === "new member")
        await db.insert(assets).values({
          userId: f.owner.id,
          type: "prompt",
          title: "New",
          content: "New",
          fileSize: 3,
          folderId: f.child.id,
        });
      if (change === "removed member") await db.delete(assets).where(eq(assets.id, f.prompt.id));
      if (change === "source deletion")
        await db.delete(assetFolders).where(eq(assetFolders.id, f.source.id));
    });
    expect((await f.copy()).status).toBe(409);
    expect(
      await db.query.assetFolders.findFirst({ where: eq(assetFolders.id, f.input.copyId) }),
    ).toBeUndefined();
    expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(0);
    expect(await db.select().from(userStorageUsage)).toHaveLength(0);
    expect(f.services.r2Service.getDeleteCalls()).toHaveLength(3);
    if (change === "asset metadata") {
      expect((await f.copy()).status).toBe(201);
      expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(1);
    }
  });

  it("rejects a target deleted during physical copying", async () => {
    const f = await fixture();
    beforeCommit(f, async () => {
      await db.delete(assetFolders).where(eq(assetFolders.id, f.target.id));
    });
    expect((await f.copy()).status).toBe(404);
    expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(0);
    expect(f.services.r2Service.getDeleteCalls()).toHaveLength(3);
  });

  it("rechecks a deletion tombstone created after preflight", async () => {
    const f = await fixture();
    beforeCommit(f, async () => {
      await db.insert(assetFolderDeleteReceipts).values({
        folderId: f.input.copyId,
        userId: f.owner.id,
        objectKeys: [],
        folderCount: 1,
        assetCount: 0,
      });
    });
    expect((await f.copy()).status).toBe(409);
    expect(
      await db.query.assetFolders.findFirst({ where: eq(assetFolders.id, f.input.copyId) }),
    ).toBeUndefined();
    expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(0);
    expect(f.services.r2Service.getDeleteCalls()).toHaveLength(3);
  });

  it("serializes same-copy attempts, replays the winner, and cleans only loser keys", async () => {
    const f = await fixture();
    together(f);
    const responses = await Promise.all([f.copy(), f.copy()]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 201]);
    const [a, b] = await Promise.all(responses.map(result));
    expect(a).toEqual(b);
    const copiedAssets = await db.select().from(assets);
    const used = new Set(copiedAssets.map(({ r2Key }) => r2Key));
    const attempted = f.copies.mock.calls.map(([, key]) => key);
    expect(new Set(attempted).size).toBe(6);
    expect(f.services.r2Service.getDeleteCalls().sort()).toEqual(
      attempted.filter((key) => !used.has(key)).sort(),
    );
    expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(1);
    expect(copiedAssets).toHaveLength(8);
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: 71, imageCount: 1, videoCount: 1, promptCount: 1 });
  });

  it("serializes distinct copies when remaining quota admits only one tree", async () => {
    const f = await fixture();
    const limit = BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes;
    await db.insert(userStorageUsage).values({ userId: f.owner.id, totalBytes: limit - 71 });
    together(f);
    const responses = await Promise.all([f.copy(), f.copy({ ...f.input, copyId: randomUUID() })]);
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 402]);
    expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(1);
    expect(f.services.r2Service.getDeleteCalls()).toHaveLength(3);
    expect(
      await db.query.userStorageUsage.findFirst({ where: eq(userStorageUsage.userId, f.owner.id) }),
    ).toMatchObject({ totalBytes: limit });
  });

  it("does not resurrect a winner deleted while another same-copy attempt is in flight", async () => {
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
    const saved = await result(winner);
    await db.delete(assetFolders).where(eq(assetFolders.id, saved.folder.id));
    release();
    expect((await stale).status).toBe(409);
    const allAssets = await db.select().from(assets);
    const referenced = new Set(allAssets.map(({ r2Key }) => r2Key));
    expect(f.services.r2Service.getDeleteCalls().sort()).toEqual(
      f.copies.mock.calls
        .map(([, key]) => key)
        .filter((key) => !referenced.has(key))
        .sort(),
    );
    expect(f.services.r2Service.getDeleteCalls()).toHaveLength(3);
    expect(
      await db.query.assetFolders.findFirst({ where: eq(assetFolders.id, saved.folder.id) }),
    ).toBeUndefined();
    expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(1);
  });

  it("rolls back folders, members, receipt, and usage on final transaction failure", async () => {
    const f = await fixture();
    beforeCommit(f, async () => {
      const database = getDb();
      const transaction = database.transaction.bind(database);
      vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) =>
        transaction(async (tx) => {
          await callback(tx);
          throw new Error("Forced rollback");
        }, config),
      );
    });
    expect((await f.copy()).status).toBe(500);
    await unchanged(f);
    expect(f.services.r2Service.getDeleteCalls()).toHaveLength(3);
  });

  it("reconciles a lost commit acknowledgement and preserves all committed keys", async () => {
    const f = await fixture();
    beforeCommit(f, async () => {
      const database = getDb();
      const transaction = database.transaction.bind(database);
      vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) => {
        await transaction(callback, config);
        throw new Error("Commit acknowledgement lost");
      });
    });
    const response = await f.copy();
    expect(response.status).toBe(200);
    expect((await result(response)).folder.id).toBe(f.input.copyId);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(1);
  });

  it("preserves committed media even if its copied root is deleted before acknowledgement reconciliation", async () => {
    const f = await fixture();
    beforeCommit(f, async () => {
      const database = getDb();
      const transaction = database.transaction.bind(database);
      vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) => {
        await transaction(callback, config);
        await db.delete(assetFolders).where(eq(assetFolders.id, f.input.copyId));
        throw new Error("Commit acknowledged after root deletion");
      });
    });
    expect((await f.copy()).status).toBe(409);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    const rootMember = await db.select().from(assets).where(eq(assets.title, "Image"));
    expect(rootMember).toHaveLength(2);
    expect(rootMember.find(({ id }) => id !== f.image.id)).toMatchObject({
      folderId: null,
      r2Key: expect.stringContaining(`/folder-copies/${f.input.copyId}/`),
    });
    expect(await db.select().from(assetFolderCopyReceipts)).toHaveLength(1);
  });

  it("retains all attempt objects when commit outcome cannot be reconciled", async () => {
    const f = await fixture();
    beforeCommit(f, async () => {
      vi.spyOn(getDb(), "transaction")
        .mockRejectedValueOnce(new Error("Unknown commit"))
        .mockRejectedValueOnce(new Error("Database unavailable"));
    });
    const response = await f.copy();
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      error: { message: "Copy outcome is unknown; retry with the same copy ID" },
    });
    expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    await unchanged(f);
  });

  it("drains delayed parallel copy workers before cleanup so late copies are deleted too", async () => {
    const f = await fixture();
    const createdKeys: string[] = [];
    let callCount = 0;
    let delayedDone = false;
    f.copies.mockImplementation(async (from, to) => {
      callCount += 1;
      if (callCount === 1) {
        createdKeys.push(to);
        await new Promise((resolve) => setTimeout(resolve, 40));
        const url = await f.physicalCopy(from, to);
        delayedDone = true;
        return url;
      }
      if (callCount === 2) {
        throw new Error("worker 2 copy failure");
      }
      createdKeys.push(to);
      return f.physicalCopy(from, to);
    });
    expect((await f.copy()).status).toBe(500);
    expect(delayedDone).toBe(true);
    const deleted = new Set(f.services.r2Service.getDeleteCalls());
    for (const key of createdKeys) {
      expect(deleted.has(key)).toBe(true);
    }
    await unchanged(f);
  });
});
