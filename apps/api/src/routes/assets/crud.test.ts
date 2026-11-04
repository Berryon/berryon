import type { ApiSuccess, ListAssets, UpdateAsset } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { assetFolders, assets, userStorageUsage } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import { crudRoute } from "./crud";

const sessionState = vi.hoisted(() => ({ userId: null as string | null }));

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () =>
    sessionState.userId ? { user: { id: sessionState.userId } } : null,
  ),
}));

const app = new Hono().route("/assets", crudRoute);

type AssetRow = typeof assets.$inferSelect;

interface ListResult {
  items: AssetRow[];
  nextCursor: string | null;
}

/** Update accepts the validated schema; the raw body may still carry unknown keys. */
function update(input: UpdateAsset & Record<string, unknown>) {
  return app.request("/assets/update", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

async function list(input: Partial<ListAssets> = {}): Promise<ListResult> {
  const response = await app.request("/assets/list", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  expect(response.status).toBe(200);
  const result = (await response.json()) as ApiSuccess<ListResult>;
  expect(result.success).toBe(true);
  return result.data;
}

async function collectPages(input: Partial<ListAssets>): Promise<AssetRow[]> {
  const items: AssetRow[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const result = await list({ ...input, cursor });
    items.push(...result.items);
    if (!result.nextCursor) return items;
    expect(result.items).toHaveLength(input.limit!);
    cursor = result.nextCursor;
  }
  throw new Error("Favorite pagination failed to terminate");
}

async function findAsset(id: string) {
  return db.query.assets.findFirst({ where: eq(assets.id, id) });
}

async function storageUsageRows(userId: string) {
  return db.select().from(userStorageUsage).where(eq(userStorageUsage.userId, userId));
}

async function updateFixture() {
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
  const [asset, foreignAsset, promptAsset] = await db
    .insert(assets)
    .values([
      {
        userId: owner.id,
        type: "image",
        title: "Poster",
        folderId: folder.id,
        fileSize: 11,
        isFavorite: false,
      },
      {
        userId: foreign.id,
        type: "video",
        title: "Private video",
        folderId: foreignFolder.id,
        fileSize: 20,
        isFavorite: false,
      },
      { userId: owner.id, type: "prompt", title: "Prompt", fileSize: 5 },
    ])
    .returning();
  sessionState.userId = owner.id;
  return { owner, foreign, asset, foreignAsset, promptAsset, folder, otherFolder, foreignFolder };
}

async function favoriteListFixture() {
  const owner = await createTestUser();
  const foreign = await createTestUser();
  const [filed, otherFiled] = await db
    .insert(assetFolders)
    .values([
      { userId: owner.id, name: "Filed" },
      { userId: owner.id, name: "Other" },
    ])
    .returning();
  const rows = await db
    .insert(assets)
    .values([
      {
        userId: owner.id,
        type: "image",
        title: "poster favorite filed",
        folderId: filed.id,
        fileSize: 10,
        isFavorite: true,
        createdAt: new Date("2026-10-20T12:00:00Z"),
      },
      {
        userId: owner.id,
        type: "image",
        title: "poster favorite unfiled",
        fileSize: 10,
        isFavorite: true,
        createdAt: new Date("2026-10-19T12:00:00Z"),
      },
      {
        userId: owner.id,
        type: "video",
        title: "favorite video filed",
        folderId: filed.id,
        fileSize: 10,
        isFavorite: true,
        createdAt: new Date("2026-10-18T12:00:00Z"),
      },
      {
        userId: owner.id,
        type: "image",
        title: "poster plain filed",
        folderId: filed.id,
        fileSize: 10,
        createdAt: new Date("2026-10-17T12:00:00Z"),
      },
      {
        userId: owner.id,
        type: "image",
        title: "poster plain other",
        folderId: otherFiled.id,
        fileSize: 10,
        createdAt: new Date("2026-10-16T12:00:00Z"),
      },
      {
        userId: owner.id,
        type: "image",
        title: "poster plain unfiled",
        fileSize: 10,
        createdAt: new Date("2026-10-15T12:00:00Z"),
      },
      {
        userId: foreign.id,
        type: "image",
        title: "poster favorite foreign",
        fileSize: 10,
        isFavorite: true,
        createdAt: new Date("2026-10-21T12:00:00Z"),
      },
    ])
    .returning();
  sessionState.userId = owner.id;
  const titles = (items: AssetRow[]) => items.map((item) => item.title);
  return { owner, foreign, filed, otherFiled, rows, titles };
}

describe("POST /assets/update favorites", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });

  it("toggles a favorite on and off without changing location, bytes, or storage usage", async () => {
    const { owner, asset } = await updateFixture();

    const favorite = await update({ assetId: asset.id, isFavorite: true });
    expect(favorite.status).toBe(200);
    const favoriteJson = (await favorite.json()) as ApiSuccess<AssetRow>;
    expect(favoriteJson.data).toMatchObject({
      id: asset.id,
      isFavorite: true,
      title: "Poster",
      folderId: asset.folderId,
      fileSize: 11,
    });
    expect(await findAsset(asset.id)).toMatchObject({
      isFavorite: true,
      title: "Poster",
      folderId: asset.folderId,
      fileSize: 11,
    });

    const unfavorite = await update({ assetId: asset.id, isFavorite: false });
    expect(unfavorite.status).toBe(200);
    expect(((await unfavorite.json()) as ApiSuccess<AssetRow>).data).toMatchObject({
      id: asset.id,
      isFavorite: false,
    });
    expect(await findAsset(asset.id)).toMatchObject({
      isFavorite: false,
      folderId: asset.folderId,
    });
    expect(await storageUsageRows(owner.id)).toEqual([]);
  });

  it("combines a favorite change with validated title and folder fields only", async () => {
    const { owner, foreign, asset, otherFolder } = await updateFixture();

    const response = await update({
      assetId: asset.id,
      isFavorite: true,
      title: "Renamed",
      folderId: otherFolder.id,
      userId: foreign.id,
      fileSize: 999,
      r2Key: "foreign-key",
    });
    expect(response.status).toBe(200);
    expect(await findAsset(asset.id)).toMatchObject({
      isFavorite: true,
      title: "Renamed",
      folderId: otherFolder.id,
      userId: owner.id,
      fileSize: 11,
      r2Key: null,
    });
    expect(await storageUsageRows(owner.id)).toEqual([]);
  });

  it("rejects a non-boolean favorite value without writing anything", async () => {
    const { asset } = await updateFixture();

    const response = await update({ assetId: asset.id, isFavorite: "yes" as unknown as boolean });
    expect(response.status).toBe(400);
    expect(await findAsset(asset.id)).toEqual(asset);
  });

  it.each(["foreign", "missing"])(
    "cannot favorite a %s asset and reports it as not found",
    async (kind) => {
      const { foreignAsset } = await updateFixture();
      const assetId = kind === "foreign" ? foreignAsset.id : crypto.randomUUID();

      const response = await update({ assetId, isFavorite: true });
      expect(response.status).toBe(404);
      if (kind === "foreign") expect(await findAsset(foreignAsset.id)).toEqual(foreignAsset);
    },
  );

  it("requires authentication before changing a favorite", async () => {
    const { asset } = await updateFixture();
    sessionState.userId = null;

    expect((await update({ assetId: asset.id, isFavorite: true })).status).toBe(401);
    expect(await findAsset(asset.id)).toEqual(asset);
  });
});

describe("POST /assets/list favoriteOnly", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });

  it("defaults new assets to non-favorite and returns the flag for every owned asset", async () => {
    const { owner, asset } = await updateFixture();
    expect(asset.isFavorite).toBe(false);

    const result = await list();
    expect(result.items).toHaveLength(2);
    expect(result.items.every((item) => item.userId === owner.id)).toBe(true);
    expect(result.items.find((item) => item.id === asset.id)?.isFavorite).toBe(false);
  });

  it("omitted and false favoriteOnly keep every owned asset", async () => {
    const { titles } = await favoriteListFixture();

    for (const input of [{}, { favoriteOnly: false }]) {
      expect(titles((await list(input)).items)).toEqual([
        "poster favorite filed",
        "poster favorite unfiled",
        "favorite video filed",
        "poster plain filed",
        "poster plain other",
        "poster plain unfiled",
      ]);
    }
  });

  it("favoriteOnly returns only this owner's favorites across folders", async () => {
    const { titles } = await favoriteListFixture();

    expect(titles((await list({ favoriteOnly: true })).items)).toEqual([
      "poster favorite filed",
      "poster favorite unfiled",
      "favorite video filed",
    ]);
  });

  it("composes favoriteOnly with folderId, type, and search filters", async () => {
    const { filed, titles } = await favoriteListFixture();

    expect(titles((await list({ favoriteOnly: true, folderId: filed.id })).items)).toEqual([
      "poster favorite filed",
      "favorite video filed",
    ]);
    expect(titles((await list({ favoriteOnly: true, folderId: null })).items)).toEqual([
      "poster favorite unfiled",
    ]);
    expect(titles((await list({ favoriteOnly: true, type: "video" })).items)).toEqual([
      "favorite video filed",
    ]);
    expect(titles((await list({ favoriteOnly: true, search: "poster" })).items)).toEqual([
      "poster favorite filed",
      "poster favorite unfiled",
    ]);
    expect(
      titles((await list({ favoriteOnly: true, folderId: filed.id, search: "poster" })).items),
    ).toEqual(["poster favorite filed"]);
  });

  it("paginates only favorites without spending pages on non-favorites", async () => {
    const { titles } = await favoriteListFixture();

    expect(titles(await collectPages({ favoriteOnly: true, limit: 1 }))).toEqual([
      "poster favorite filed",
      "poster favorite unfiled",
      "favorite video filed",
    ]);
  });

  it("treats a cursor that is not a favorite as a plain creation-time boundary", async () => {
    const { rows, titles } = await favoriteListFixture();
    const plainFiled = rows.find((row) => row.title === "poster plain filed")!;

    // The cursor asset itself is not a favorite and is newer than all favorite rows.
    expect(titles((await list({ favoriteOnly: true, cursor: plainFiled.id })).items)).toEqual([]);
  });

  it("requires a session before listing favorites", async () => {
    const response = await app.request("/assets/list", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ favoriteOnly: true }),
    });
    expect(response.status).toBe(401);
  });
});
