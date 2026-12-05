import type { ApiSuccess } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, getDb } from "../../db";
import { assetFolders, assets, user } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import { folderContentsRoute } from "./folder-contents";
import { folderInitializeRoute } from "./folder-initialize";
import { foldersRoute } from "./folders";

const session = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () => (session.userId ? { user: { id: session.userId } } : null)),
}));

type Folder = typeof assetFolders.$inferSelect;
const app = new Hono()
  .route("/folders", foldersRoute)
  .route("/folders", folderInitializeRoute)
  .route("/folders", folderContentsRoute);

const initialize = () => app.request("/folders/initialize", { method: "POST" });
const folderAction = (action: string, input: object = {}) =>
  app.request(`/folders/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
const data = async (response: Response) => ((await response.json()) as ApiSuccess<Folder[]>).data;
const marker = async (ownerId: string) => {
  const [owner] = await db
    .select({ initializedAt: user.assetLibraryInitializedAt })
    .from(user)
    .where(eq(user.id, ownerId));
  return owner?.initializedAt;
};

describe("POST /folders/initialize", () => {
  beforeEach(() => {
    session.userId = null;
    vi.restoreAllMocks();
  });

  it("requires an owner session and leaves list read only", async () => {
    expect((await initialize()).status).toBe(401);
    session.userId = crypto.randomUUID();
    expect((await initialize()).status).toBe(404);

    const owner = await createTestUser();
    session.userId = owner.id;
    expect(await data(await folderAction("list"))).toEqual([]);
    expect(await marker(owner.id)).toBeNull();
    expect(await db.select().from(assetFolders)).toEqual([]);
  });

  it("serializes concurrent calls and returns the same single root", async () => {
    const owner = await createTestUser();
    session.userId = owner.id;
    const responses = await Promise.all([initialize(), initialize(), initialize()]);
    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]);
    const trees = await Promise.all(responses.map(data));
    expect(trees[0]).toHaveLength(1);
    expect(trees[0][0]).toMatchObject({ userId: owner.id, name: "Others", parentId: null });
    expect(trees.map((tree) => tree[0].id)).toEqual(Array(3).fill(trees[0][0].id));
    expect(await db.select().from(assetFolders)).toHaveLength(1);
    expect(await marker(owner.id)).toBeInstanceOf(Date);
  });

  it("does not adopt an existing same-name folder or file null assets", async () => {
    const owner = await createTestUser();
    const foreign = await createTestUser();
    session.userId = owner.id;
    const [existing, foreignFolder] = await db
      .insert(assetFolders)
      .values([
        { userId: owner.id, name: "Others" },
        { userId: foreign.id, name: "Private" },
      ])
      .returning();
    const [unfiled] = await db
      .insert(assets)
      .values({ userId: owner.id, type: "prompt", title: "Unfiled", fileSize: 7 })
      .returning();

    const response = await initialize();
    expect(response.status).toBe(200);
    const folders = await data(response);
    expect(folders).toHaveLength(2);
    expect(folders.map(({ name }) => name)).toEqual(["Others", "Others"]);
    expect(folders.find(({ id }) => id !== existing.id)).toMatchObject({
      userId: owner.id,
      parentId: null,
    });
    expect(folders.some(({ id }) => id === foreignFolder.id)).toBe(false);
    expect(await db.query.assets.findFirst({ where: eq(assets.id, unfiled.id) })).toEqual(unfiled);
    expect(
      await db.query.assetFolders.findFirst({ where: eq(assetFolders.id, existing.id) }),
    ).toEqual(existing);
    expect(await marker(foreign.id)).toBeNull();
  });

  it("returns the current tree after ordinary edits and never reseeds a deleted folder", async () => {
    const owner = await createTestUser();
    session.userId = owner.id;
    const [seed] = await data(await initialize());
    const created = await folderAction("create", { name: "Child", parentId: seed.id });
    expect(created.status).toBe(201);
    const child = ((await created.json()) as ApiSuccess<Folder>).data;
    const [member] = await db
      .insert(assets)
      .values({
        userId: owner.id,
        type: "prompt",
        title: "In child",
        folderId: child.id,
        fileSize: 8,
      })
      .returning();
    const contents = await folderAction("contents", { folderId: seed.id });
    expect(contents.status).toBe(200);
    expect((await contents.json()) as ApiSuccess<{ assets: { id: string }[] }>).toMatchObject({
      data: { assets: [{ id: member.id }] },
    });
    expect((await folderAction("update", { folderId: seed.id, name: "Renamed" })).status).toBe(200);
    expect((await folderAction("update", { folderId: child.id, parentId: null })).status).toBe(200);
    expect((await folderAction("delete", { folderId: seed.id })).status).toBe(200);

    const current = await data(await initialize());
    expect(current.map(({ id }) => id)).toEqual([child.id]);
    expect(current[0].parentId).toBeNull();
    expect(await db.query.assets.findFirst({ where: eq(assets.id, member.id) })).toEqual(member);
    expect((await data(await initialize())).map(({ id }) => id)).toEqual([child.id]);
    expect(await marker(owner.id)).toBeInstanceOf(Date);
  });

  it("rolls back the seed and marker together when the transaction fails", async () => {
    const owner = await createTestUser();
    session.userId = owner.id;
    const database = getDb();
    const transaction = database.transaction.bind(database);
    vi.spyOn(database, "transaction").mockImplementationOnce(async (callback, config) =>
      transaction(async (tx) => {
        await callback(tx);
        throw new Error("Forced rollback");
      }, config),
    );

    expect((await initialize()).status).toBe(500);
    expect(await db.select().from(assetFolders).where(eq(assetFolders.userId, owner.id))).toEqual(
      [],
    );
    expect(await marker(owner.id)).toBeNull();
    expect(await data(await initialize())).toHaveLength(1);
  });
});
