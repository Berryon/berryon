import type { ListAssets } from "@repo/shared";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { assetFolders, assets } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import { crudRoute } from "./crud";

const sessionState = vi.hoisted(() => ({ userId: null as string | null }));

vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => {
    if (!sessionState.userId) return null;
    return {
      user: { id: sessionState.userId },
      session: { id: `test-session-${sessionState.userId}` },
    };
  }),
}));

const app = new Hono().route("/assets", crudRoute);

interface AssetFixture {
  id: string;
  createdAt: string;
  title?: string;
  type?: "image" | "video" | "prompt";
  folderId?: string | null;
}

interface ListResult {
  items: Array<{
    id: string;
    userId: string;
    title: string;
    type: string;
    folderId: string | null;
  }>;
  nextCursor: string | null;
}

function assetId(value: number) {
  return `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
}

async function insertAssets(userId: string, fixtures: AssetFixture[]) {
  await db.insert(assets).values(
    fixtures.map((fixture) => ({
      userId,
      fileSize: 10,
      title: "Test asset",
      type: "image",
      ...fixture,
      // Supply the original timestamp to PostgreSQL, preserving all six fractional digits.
      createdAt: sql`${fixture.createdAt}::timestamptz`,
    })),
  );
}

async function list(input: Partial<ListAssets> = {}): Promise<ListResult> {
  const response = await app.request("/assets/list", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  expect(response.status).toBe(200);
  const result = (await response.json()) as { success: boolean; data: ListResult };
  expect(result.success).toBe(true);
  return result.data;
}

async function collectPages(input: Partial<ListAssets>): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const result = await list({ ...input, cursor });
    ids.push(...result.items.map((item) => item.id));
    if (!result.nextCursor) return ids;
    expect(result.items).toHaveLength(input.limit!);
    expect(result.nextCursor).toBe(result.items.at(-1)?.id);
    cursor = result.nextCursor;
  }
  throw new Error("Asset pagination failed to terminate");
}

describe("POST /assets/list pagination", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });

  it("visits every asset once when UUID order differs from creation order", async () => {
    const owner = await createTestUser();
    const foreign = await createTestUser();
    sessionState.userId = owner.id;
    const chronologicalIds = [2, 9, 1, 8, 4];
    await insertAssets(
      owner.id,
      chronologicalIds.map((id, index) => ({
        id: assetId(id),
        createdAt: `2026-10-${String(20 - index).padStart(2, "0")}T12:00:00Z`,
      })),
    );
    await insertAssets(foreign.id, [{ id: assetId(99), createdAt: "2026-10-21T12:00:00Z" }]);

    const ids = await collectPages({ limit: 2 });
    expect(ids).toEqual(chronologicalIds.map(assetId));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each([1, 2])(
    "retains timestamp ties and adjacent microseconds with page size %i",
    async (limit) => {
      const owner = await createTestUser();
      sessionState.userId = owner.id;
      await insertAssets(owner.id, [
        { id: assetId(2), createdAt: "2026-10-20T12:00:00.123789Z" },
        { id: assetId(9), createdAt: "2026-10-20T12:00:00.123788Z" },
        { id: assetId(8), createdAt: "2026-10-20T12:00:00.123789Z" },
        { id: assetId(5), createdAt: "2026-10-20T12:00:00.123789Z" },
        { id: assetId(1), createdAt: "2026-10-20T12:00:00.123001Z" },
        { id: assetId(3), createdAt: "2026-10-20T12:00:00.122999Z" },
      ]);

      expect(await collectPages({ limit })).toEqual([8, 5, 2, 9, 1, 3].map(assetId));
    },
  );

  it("keeps folder, type, and case-insensitive search filters on every page", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    const [folder, otherFolder] = await db
      .insert(assetFolders)
      .values([
        { userId: owner.id, name: "Posters" },
        { userId: owner.id, name: "Other" },
      ])
      .returning();
    await insertAssets(owner.id, [
      { id: assetId(2), createdAt: "2026-10-20T12:00:00Z", title: "POSTER 1", folderId: folder.id },
      {
        id: assetId(7),
        createdAt: "2026-10-19T12:00:00Z",
        title: "Poster 2",
        folderId: otherFolder.id,
      },
      { id: assetId(9), createdAt: "2026-10-18T12:00:00Z", title: "Poster 3", folderId: folder.id },
      {
        id: assetId(1),
        createdAt: "2026-10-17T12:00:00Z",
        title: "Poster video",
        folderId: folder.id,
        type: "video",
      },
      { id: assetId(8), createdAt: "2026-10-16T12:00:00Z", title: "Portrait", folderId: folder.id },
      { id: assetId(4), createdAt: "2026-10-15T12:00:00Z", title: "poster 4", folderId: folder.id },
    ]);

    expect(
      await collectPages({ folderId: folder.id, type: "image", search: "poster", limit: 1 }),
    ).toEqual([2, 9, 4].map(assetId));
  });

  it("returns no next cursor for a terminal page containing exactly limit items", async () => {
    const owner = await createTestUser();
    sessionState.userId = owner.id;
    await insertAssets(owner.id, [
      { id: assetId(1), createdAt: "2026-10-20T12:00:00Z" },
      { id: assetId(2), createdAt: "2026-10-19T12:00:00Z" },
      { id: assetId(3), createdAt: "2026-10-18T12:00:00Z" },
      { id: assetId(4), createdAt: "2026-10-17T12:00:00Z" },
    ]);

    const first = await list({ limit: 2 });
    expect(first.items.map((item) => item.id)).toEqual([1, 2].map(assetId));
    expect(first.nextCursor).toBe(assetId(2));
    const last = await list({ limit: 2, cursor: first.nextCursor! });
    expect(last.items.map((item) => item.id)).toEqual([3, 4].map(assetId));
    expect(last.nextCursor).toBeNull();
  });

  it("distinguishes all folders, unfiled assets, and a specific folder", async () => {
    const owner = await createTestUser();
    const foreign = await createTestUser();
    sessionState.userId = owner.id;
    const [folder] = await db
      .insert(assetFolders)
      .values({ userId: owner.id, name: "Filed" })
      .returning();
    await insertAssets(owner.id, [
      { id: assetId(1), createdAt: "2026-10-20T12:00:00Z", folderId: folder.id },
      { id: assetId(2), createdAt: "2026-10-19T12:00:00Z", folderId: null },
      { id: assetId(3), createdAt: "2026-10-18T12:00:00Z" },
    ]);
    await insertAssets(foreign.id, [{ id: assetId(99), createdAt: "2026-10-21T12:00:00Z" }]);

    for (const input of [{}, { folderId: undefined }]) {
      expect((await list(input)).items.map((item) => item.id)).toEqual([1, 2, 3].map(assetId));
    }
    const unfiled = await list({ folderId: null });
    expect(unfiled.items.map((item) => item.id)).toEqual([2, 3].map(assetId));
    expect(unfiled.items.every((item) => item.folderId === null && item.userId === owner.id)).toBe(
      true,
    );
    expect((await list({ folderId: folder.id })).items.map((item) => item.id)).toEqual([
      assetId(1),
    ]);
  });

  it("paginates only the owner's matching unfiled assets with type and search filters", async () => {
    const owner = await createTestUser();
    const foreign = await createTestUser();
    sessionState.userId = owner.id;
    const [folder] = await db
      .insert(assetFolders)
      .values({ userId: owner.id, name: "Filed" })
      .returning();
    await insertAssets(owner.id, [
      { id: assetId(2), createdAt: "2026-10-20T12:00:00.123789Z", title: "POSTER 1" },
      {
        id: assetId(8),
        createdAt: "2026-10-20T12:00:00.123789Z",
        title: "Poster filed",
        folderId: folder.id,
      },
      { id: assetId(9), createdAt: "2026-10-20T12:00:00.123788Z", title: "poster 2" },
      {
        id: assetId(1),
        createdAt: "2026-10-20T12:00:00.123787Z",
        title: "Poster video",
        type: "video",
      },
      { id: assetId(7), createdAt: "2026-10-20T12:00:00.123786Z", title: "Portrait" },
      { id: assetId(4), createdAt: "2026-10-20T12:00:00.123785Z", title: "Poster 3" },
    ]);
    await insertAssets(foreign.id, [
      { id: assetId(99), createdAt: "2026-10-21T12:00:00Z", title: "Poster foreign" },
    ]);

    expect(
      await collectPages({ folderId: null, type: "image", search: "poster", limit: 1 }),
    ).toEqual([2, 9, 4].map(assetId));
    expect(
      await list({ folderId: null, type: "image", search: "poster", cursor: assetId(99) }),
    ).toEqual({
      items: [],
      nextCursor: null,
    });
  });

  it.each(["foreign", "missing"])("returns no items for a %s cursor", async (kind) => {
    const owner = await createTestUser();
    const foreign = await createTestUser();
    sessionState.userId = owner.id;
    await insertAssets(owner.id, [
      { id: assetId(1), createdAt: "2026-10-19T12:00:00Z" },
      { id: assetId(2), createdAt: "2026-10-18T12:00:00Z" },
    ]);
    await insertAssets(foreign.id, [{ id: assetId(99), createdAt: "2026-10-20T12:00:00Z" }]);

    const cursor = assetId(kind === "foreign" ? 99 : 98);
    expect(await list({ limit: 1, cursor })).toEqual({ items: [], nextCursor: null });
  });

  it("requires a session before listing assets", async () => {
    const response = await app.request("/assets/list", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(response.status).toBe(401);
  });
});
