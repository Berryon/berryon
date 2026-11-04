import { randomUUID } from "node:crypto";
import { BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db, getDb } from "../../db";
import { aiImages, assets, projects, userStorageUsage } from "../../db/schema";
import * as storage from "../../lib/storage-service";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { canvasRoute } from "./canvas";
import { copyRoute } from "./copy";
import { crudRoute } from "./crud";

const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => ({ user: { id: session.userId } })),
}));
const size = 1024;
const limit = BERRYON_WORKSPACE_STORAGE_LIMITS_BYTES.free;
const modes = ["save-from-canvas", "copy-to-canvas"] as const;

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function fixture(mode: (typeof modes)[number]) {
  const owner = await createTestUser();
  session.userId = owner.id;
  const project = await createTestProject(owner.id);
  const [source] = await db
    .insert(aiImages)
    .values({
      projectId: project.id,
      userId: owner.id,
      r2Key: `projects/${project.id}/source.png`,
      r2Url: "https://img.berryon.art/source.png",
      width: 16,
      height: 8,
      fileSize: size,
    })
    .returning();
  const [asset] = await db
    .insert(assets)
    .values({
      userId: owner.id,
      type: "image",
      title: "Source",
      fileSize: size,
      r2Key: `assets/${owner.id}/source.png`,
      r2Url: "https://img.berryon.art/asset.png",
    })
    .returning();
  const services = createMockServices();
  const physicalCopy = async (_from: string, to: string) => {
    services.r2Service.setHeadSize(to, size);
    return `https://img.berryon.art/${to}`;
  };
  const copy = vi.spyOn(services.r2Service, "copyObject").mockImplementation(physicalCopy);
  const app = new Hono()
    .use("*", servicesMiddleware(services))
    .route("/assets", canvasRoute)
    .route("/assets", copyRoute)
    .route("/assets", crudRoute);
  const post = (path: string, input: unknown) =>
    app.request(`/assets/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  const legacy = () =>
    post(
      mode,
      mode === "save-from-canvas"
        ? { aiImageId: source.id }
        : { assetId: asset.id, projectId: project.id },
    );
  const duplicate = () => post("copy", { assetId: asset.id, folderId: null, copyId: randomUUID() });
  return { owner, project, source, asset, services, copy, physicalCopy, legacy, duplicate, post };
}

async function counts(ownerId: string) {
  return {
    assets: await db.select().from(assets).where(eq(assets.userId, ownerId)),
    images: await db.select().from(aiImages).where(eq(aiImages.userId, ownerId)),
    usage: await db.select().from(userStorageUsage).where(eq(userStorageUsage.userId, ownerId)),
  };
}

describe("asset canvas quota admission", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(modes)("rechecks %s after a different copy entrance fills quota", async (mode) => {
    const f = await fixture(mode);
    await db.insert(userStorageUsage).values({ userId: f.owner.id, totalBytes: limit - size });
    const reached = deferred();
    const release = deferred();
    let first = true;
    f.copy.mockImplementation(async (from, to) => {
      const url = await f.physicalCopy(from, to);
      if (first) {
        first = false;
        reached.resolve();
        await release.promise;
      }
      return url;
    });
    const pending = f.legacy();
    await reached.promise;
    let winner: Response;
    try {
      winner = await f.duplicate();
    } finally {
      release.resolve();
    }
    expect(winner.status).toBe(201);
    expect((await pending).status).toBe(402);
    const saved = await counts(f.owner.id);
    expect(saved.assets).toHaveLength(2);
    expect(saved.images).toHaveLength(1);
    expect(saved.usage[0]).toMatchObject({ totalBytes: limit, canvasUploadBytes: 0 });
    expect(f.services.r2Service.getDeleteCalls()).toEqual([f.copy.mock.calls[0][1]]);
  });

  it("rejects a project soft-deleted while copying and cleans only its uncommitted key", async () => {
    const f = await fixture("copy-to-canvas");
    const reached = deferred();
    const release = deferred();
    f.copy.mockImplementation(async (from, to) => {
      const url = await f.physicalCopy(from, to);
      reached.resolve();
      await release.promise;
      return url;
    });
    const pending = f.legacy();
    await reached.promise;
    try {
      await db.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, f.project.id));
    } finally {
      release.resolve();
    }
    expect((await pending).status).toBe(404);
    const saved = await counts(f.owner.id);
    expect(saved.assets).toHaveLength(1);
    expect(saved.images).toHaveLength(1);
    expect(saved.usage).toHaveLength(0);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([f.copy.mock.calls[0][1]]);
    expect((await f.legacy()).status).toBe(404);
    expect(f.copy).toHaveBeenCalledTimes(1);
  });

  it.each(modes)("rolls back the %s record when its counter fails", async (mode) => {
    const f = await fixture(mode);
    const method =
      mode === "save-from-canvas" ? "incrementAssetStorageUsage" : "incrementCanvasUpload";
    vi.spyOn(storage, method).mockRejectedValueOnce(new Error("Counter unavailable"));
    expect((await f.legacy()).status).toBe(500);
    const saved = await counts(f.owner.id);
    expect(saved.assets).toHaveLength(1);
    expect(saved.images).toHaveLength(1);
    expect(saved.usage).toHaveLength(0);
    expect(f.services.r2Service.getDeleteCalls()).toEqual([f.copy.mock.calls[0][1]]);
  });

  it.each(modes)(
    "recovers %s after a committed transaction loses its acknowledgement",
    async (mode) => {
      const f = await fixture(mode);
      const database = getDb();
      const transaction = database.transaction.bind(database);
      vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) => {
        await transaction(callback, config);
        throw new Error("Commit acknowledgement lost");
      });
      expect((await f.legacy()).status).toBe(201);
      const saved = await counts(f.owner.id);
      expect(saved.assets).toHaveLength(mode === "save-from-canvas" ? 2 : 1);
      expect(saved.images).toHaveLength(mode === "copy-to-canvas" ? 2 : 1);
      expect(saved.usage[0].totalBytes + saved.usage[0].canvasUploadBytes).toBe(size);
      expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    },
  );

  it.each(modes)(
    "retains %s storage if commit and reconciliation are both unknown",
    async (mode) => {
      const f = await fixture(mode);
      vi.spyOn(getDb(), "transaction")
        .mockRejectedValueOnce(new Error("Unknown commit"))
        .mockRejectedValueOnce(new Error("Database unavailable"));
      expect((await f.legacy()).status).toBe(500);
      expect(f.services.r2Service.getDeleteCalls()).toEqual([]);
    },
  );

  it("serializes prompt admissions and rolls back a failed prompt counter", async () => {
    const f = await fixture("save-from-canvas");
    await db.insert(userStorageUsage).values({ userId: f.owner.id, totalBytes: limit - size });
    const prompt = () => f.post("create-prompt", { title: "Prompt", content: "a".repeat(size) });
    const responses = await Promise.all([prompt(), prompt()]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 402]);
    expect((await counts(f.owner.id)).usage[0]).toMatchObject({
      totalBytes: limit,
      promptCount: 1,
    });
    await db
      .update(userStorageUsage)
      .set({ totalBytes: limit - size })
      .where(eq(userStorageUsage.userId, f.owner.id));
    vi.spyOn(storage, "incrementAssetStorageUsage").mockRejectedValueOnce(
      new Error("Counter failed"),
    );
    expect((await prompt()).status).toBe(500);
    const saved = await counts(f.owner.id);
    expect(saved.assets.filter((asset) => asset.type === "prompt")).toHaveLength(1);
    expect(saved.usage[0]).toMatchObject({ totalBytes: limit - size, promptCount: 1 });
  });
});
