import type { ApiSuccess, UpdateAsset } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { assetFolders, assets } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import { crudRoute } from "./crud";
import { foldersRoute } from "./folders";

const sessionState = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () =>
    sessionState.userId ? { user: { id: sessionState.userId } } : null,
  ),
}));

const app = new Hono().route("/assets", crudRoute).route("/folders", foldersRoute);

function update(input: UpdateAsset) {
  return app.request("/assets/update", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

async function fixture() {
  const owner = await createTestUser();
  const foreign = await createTestUser();
  const [folder, otherFolder, foreignFolder] = await db
    .insert(assetFolders)
    .values([
      { userId: owner.id, name: "Original" },
      { userId: owner.id, name: "Target" },
      { userId: foreign.id, name: "Private" },
    ])
    .returning();
  const [asset, foreignAsset] = await db
    .insert(assets)
    .values([
      { userId: owner.id, type: "image", title: "Original", folderId: folder.id, fileSize: 10 },
      {
        userId: foreign.id,
        type: "video",
        title: "Private video",
        folderId: foreignFolder.id,
        fileSize: 20,
      },
    ])
    .returning();
  sessionState.userId = owner.id;
  return { asset, foreignAsset, folder, otherFolder, foreignFolder };
}

describe("POST /assets/update folder ownership", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });

  it("moves an owned asset into an owned folder", async () => {
    const { asset, otherFolder } = await fixture();
    const response = await update({ assetId: asset.id, folderId: otherFolder.id });
    expect(response.status).toBe(200);
    const json = (await response.json()) as ApiSuccess<typeof assets.$inferSelect>;
    expect(json.data).toMatchObject({ id: asset.id, folderId: otherFolder.id, title: asset.title });
    expect(await db.query.assets.findFirst({ where: eq(assets.id, asset.id) })).toMatchObject({
      folderId: otherFolder.id,
    });
  });

  it.each(["foreign", "missing"])(
    "rejects a %s target folder without moving or renaming the asset",
    async (kind) => {
      const { asset, foreignFolder } = await fixture();
      const response = await update({
        assetId: asset.id,
        folderId: kind === "foreign" ? foreignFolder.id : crypto.randomUUID(),
        title: "Must not apply",
      });
      expect(response.status).toBe(404);
      expect(await db.query.assets.findFirst({ where: eq(assets.id, asset.id) })).toEqual(asset);
    },
  );

  it("moves an owned asset to the unfiled root", async () => {
    const { asset } = await fixture();
    const response = await update({ assetId: asset.id, folderId: null });
    expect(response.status).toBe(200);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, asset.id) })).toMatchObject({
      title: asset.title,
      folderId: null,
    });
  });

  it("serializes asset moves with target folder deletion without a foreign-key failure", async () => {
    const { asset, otherFolder } = await fixture();
    const [move, deletion] = await Promise.all([
      update({ assetId: asset.id, folderId: otherFolder.id }),
      app.request("/folders/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ folderId: otherFolder.id }),
      }),
    ]);
    expect([200, 404]).toContain(move.status);
    expect(deletion.status).toBe(200);
    expect(
      await db.query.assetFolders.findFirst({ where: eq(assetFolders.id, otherFolder.id) }),
    ).toBeUndefined();
    expect(await db.query.assets.findFirst({ where: eq(assets.id, asset.id) })).toMatchObject({
      id: asset.id,
      title: asset.title,
      folderId: move.status === 200 ? null : asset.folderId,
    });
  });

  it("keeps rename-only requests in the existing folder", async () => {
    const { asset } = await fixture();
    const response = await update({ assetId: asset.id, title: "Renamed" });
    expect(response.status).toBe(200);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, asset.id) })).toMatchObject({
      title: "Renamed",
      folderId: asset.folderId,
    });
  });

  it("cannot move or rename a foreign asset even into an owned folder", async () => {
    const { foreignAsset, otherFolder } = await fixture();
    const response = await update({
      assetId: foreignAsset.id,
      folderId: otherFolder.id,
      title: "Must not apply",
    });
    expect(response.status).toBe(404);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, foreignAsset.id) })).toEqual(
      foreignAsset,
    );
  });

  it("requires authentication before modifying an asset", async () => {
    const { asset, otherFolder } = await fixture();
    sessionState.userId = null;
    expect((await update({ assetId: asset.id, folderId: otherFolder.id })).status).toBe(401);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, asset.id) })).toEqual(asset);
  });
});

describe("POST /assets/update dimension backfill", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });

  it("fills null dimensions without changing title or folder", async () => {
    const { asset } = await fixture();
    const response = await update({ assetId: asset.id, width: 640, height: 480 });
    expect(response.status).toBe(200);
    const json = (await response.json()) as ApiSuccess<typeof assets.$inferSelect>;
    expect(json.data).toMatchObject({
      id: asset.id,
      width: 640,
      height: 480,
      title: asset.title,
      folderId: asset.folderId,
    });
    expect(await db.query.assets.findFirst({ where: eq(assets.id, asset.id) })).toMatchObject({
      width: 640,
      height: 480,
    });
  });

  it("never overwrites dimensions that are already known", async () => {
    const { asset } = await fixture();
    await db.update(assets).set({ width: 800, height: 600 }).where(eq(assets.id, asset.id));
    const response = await update({ assetId: asset.id, width: 100, height: 100 });
    expect(response.status).toBe(200);
    const json = (await response.json()) as ApiSuccess<typeof assets.$inferSelect>;
    expect(json.data).toMatchObject({ width: 800, height: 600 });
    expect(await db.query.assets.findFirst({ where: eq(assets.id, asset.id) })).toMatchObject({
      width: 800,
      height: 600,
    });
  });

  it("fills only the missing dimension when one is already known", async () => {
    const { asset } = await fixture();
    await db.update(assets).set({ width: 320 }).where(eq(assets.id, asset.id));
    const response = await update({ assetId: asset.id, width: 999, height: 240 });
    expect(response.status).toBe(200);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, asset.id) })).toMatchObject({
      width: 320,
      height: 240,
    });
  });

  it("backfills width and height independently across single-field updates", async () => {
    const { asset } = await fixture();
    expect((await update({ assetId: asset.id, width: 640 })).status).toBe(200);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, asset.id) })).toMatchObject({
      width: 640,
      height: null,
    });
    expect((await update({ assetId: asset.id, height: 480 })).status).toBe(200);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, asset.id) })).toMatchObject({
      width: 640,
      height: 480,
    });
  });

  it.each([{ width: 0 }, { height: -1 }, { width: 100_001 }, { height: 1.5 }])(
    "rejects invalid dimension backfill %o",
    async (invalid) => {
      const { asset } = await fixture();
      const response = await update({ assetId: asset.id, ...invalid });
      expect(response.status).toBe(400);
      expect(await db.query.assets.findFirst({ where: eq(assets.id, asset.id) })).toMatchObject({
        width: null,
        height: null,
      });
    },
  );
});
