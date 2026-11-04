import type { ApiSuccess } from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { assetFolders, assets } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import { folderContentsRoute } from "./folder-contents";

const session = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => (session.userId ? { user: { id: session.userId } } : null)),
}));
const app = new Hono().route("/folders", folderContentsRoute);
const contents = (folderId: string) =>
  app.request("/folders/contents", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ folderId }),
  });

async function fixture() {
  const owner = await createTestUser();
  const foreign = await createTestUser();
  const [root, outside, foreignFolder] = await db
    .insert(assetFolders)
    .values([
      { userId: owner.id, name: "Root" },
      { userId: owner.id, name: "Outside" },
      { userId: foreign.id, name: "Private" },
    ])
    .returning();
  const [child] = await db
    .insert(assetFolders)
    .values({ userId: owner.id, name: "Child", parentId: root.id })
    .returning();
  const [deep, empty] = await db
    .insert(assetFolders)
    .values([
      { userId: owner.id, name: "Deep", parentId: child.id },
      { userId: owner.id, name: "Empty", parentId: root.id },
    ])
    .returning();
  session.userId = owner.id;
  return { owner, foreign, root, child, deep, empty, outside, foreignFolder };
}

describe("POST /folders/contents", () => {
  beforeEach(() => {
    session.userId = null;
  });

  it("returns all nested mixed members beyond the normal list page and retains empty folders", async () => {
    const f = await fixture();
    const rows = await db
      .insert(assets)
      .values(
        Array.from({ length: 63 }, (_, index) => ({
          userId: f.owner.id,
          type: ["image", "video", "prompt"][index % 3],
          title: `Member ${index}`,
          folderId: [f.root.id, f.child.id, f.deep.id][index % 3],
          fileSize: 10,
        })),
      )
      .returning();
    await db.insert(assets).values([
      { userId: f.owner.id, type: "image", title: "Outside", folderId: f.outside.id, fileSize: 10 },
      { userId: f.owner.id, type: "prompt", title: "Unfiled", fileSize: 10 },
      {
        userId: f.foreign.id,
        type: "video",
        title: "Foreign",
        folderId: f.foreignFolder.id,
        fileSize: 10,
      },
    ]);
    const response = await contents(f.root.id);
    expect(response.status).toBe(200);
    const { data } = (await response.json()) as ApiSuccess<{
      folder: { id: string };
      folders: { id: string }[];
      assets: { id: string; type: string }[];
    }>;
    expect(data.folder.id).toBe(f.root.id);
    expect(data.folders.map(({ id }) => id).sort()).toEqual(
      [f.root.id, f.child.id, f.deep.id, f.empty.id].sort(),
    );
    expect(data.assets.map(({ id }) => id).sort()).toEqual(rows.map(({ id }) => id).sort());
    expect(new Set(data.assets.map(({ type }) => type))).toEqual(
      new Set(["image", "video", "prompt"]),
    );
  });

  it("loads every folder batch and preserves microsecond ordering across batches", async () => {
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
    const earlierId = "ffffffff-ffff-4fff-8fff-fffffffffff1";
    const laterId = "00000000-0000-4000-8000-000000000002";
    await db.insert(assets).values([
      {
        id: earlierId,
        userId: f.owner.id,
        folderId: f.root.id,
        type: "prompt",
        title: "Earlier",
        fileSize: 1,
        createdAt: sql`'2026-10-20T00:00:00.000001Z'::timestamptz`,
      },
      {
        id: laterId,
        userId: f.owner.id,
        folderId: children[1000].id,
        type: "prompt",
        title: "Later",
        fileSize: 1,
        createdAt: sql`'2026-10-20T00:00:00.000002Z'::timestamptz`,
      },
    ]);
    const response = await contents(f.root.id);
    expect(response.status).toBe(200);
    const { data } = (await response.json()) as ApiSuccess<{
      folders: { id: string }[];
      assets: { id: string }[];
    }>;
    expect(data.folders).toHaveLength(1005);
    expect(data.assets.map(({ id }) => id)).toEqual([earlierId, laterId]);
  });

  it("returns an owned empty subtree without inventing members", async () => {
    const f = await fixture();
    const response = await contents(f.empty.id);
    expect(response.status).toBe(200);
    const { data } = (await response.json()) as ApiSuccess<{
      folder: { id: string };
      folders: unknown[];
      assets: unknown[];
    }>;
    expect(data.folder.id).toBe(f.empty.id);
    expect(data.folders).toHaveLength(1);
    expect(data.assets).toEqual([]);
  });

  it("does not reveal foreign or missing folders", async () => {
    const f = await fixture();
    expect((await contents(f.foreignFolder.id)).status).toBe(404);
    expect((await contents(crypto.randomUUID())).status).toBe(404);
  });

  it("rejects a corrupt reachable cycle without mutations", async () => {
    const f = await fixture();
    await db
      .update(assetFolders)
      .set({ parentId: f.deep.id })
      .where(eq(assetFolders.id, f.root.id));
    const before = await db.select().from(assetFolders);
    expect((await contents(f.root.id)).status).toBe(400);
    expect(await db.select().from(assetFolders)).toEqual(before);
  });

  it("requires authentication and validates the folder identifier", async () => {
    expect((await contents(crypto.randomUUID())).status).toBe(401);
    const f = await fixture();
    expect((await contents("invalid")).status).toBe(400);
    expect((await contents(f.root.id)).status).toBe(200);
  });
});
