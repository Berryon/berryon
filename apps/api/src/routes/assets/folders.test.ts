import type { ApiSuccess } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { assetFolders, assets } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import { foldersRoute } from "./folders";

const sessionState = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () =>
    sessionState.userId ? { user: { id: sessionState.userId } } : null,
  ),
}));

type Folder = typeof assetFolders.$inferSelect;
const app = new Hono().route("/folders", foldersRoute);

function request(action: string, input: object = {}) {
  return app.request(`/folders/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

async function create(name: string, parentId?: string | null) {
  const response = await request("create", { name, parentId });
  expect(response.status).toBe(201);
  const { data } = (await response.json()) as ApiSuccess<Folder>;
  expect(data).toMatchObject({ name, parentId: parentId ?? null });
  const [folder] = await db.select().from(assetFolders).where(eq(assetFolders.id, data.id));
  return folder;
}

async function fixture() {
  const owner = await createTestUser();
  const foreign = await createTestUser();
  sessionState.userId = owner.id;
  const root = await create("Root");
  const child = await create("Child", root.id);
  const grandchild = await create("Grandchild", child.id);
  const target = await create("Target", null);
  const [foreignFolder] = await db
    .insert(assetFolders)
    .values({ userId: foreign.id, name: "Private" })
    .returning();
  const [member, descendantMember, foreignMember] = await db
    .insert(assets)
    .values([
      { userId: owner.id, type: "prompt", title: "Child asset", folderId: child.id, fileSize: 10 },
      {
        userId: owner.id,
        type: "image",
        title: "Grandchild asset",
        folderId: grandchild.id,
        fileSize: 20,
      },
      {
        userId: foreign.id,
        type: "video",
        title: "Private asset",
        folderId: foreignFolder.id,
        fileSize: 30,
      },
    ])
    .returning();
  return {
    owner,
    root,
    child,
    grandchild,
    target,
    foreignFolder,
    member,
    descendantMember,
    foreignMember,
  };
}

async function folder(id: string) {
  return db.query.assetFolders.findFirst({ where: eq(assetFolders.id, id) });
}

describe("asset folder trees", () => {
  beforeEach(() => {
    sessionState.userId = null;
  });

  it("creates nested folders and lists the owner's flat tree with parent IDs", async () => {
    const f = await fixture();
    expect(f.root.parentId).toBeNull();
    expect(f.target.parentId).toBeNull();
    expect(f.child.parentId).toBe(f.root.id);
    expect(f.grandchild.parentId).toBe(f.child.id);
    const response = await request("list");
    expect(response.status).toBe(200);
    const { data } = (await response.json()) as ApiSuccess<Folder[]>;
    expect(data.map(({ id, parentId }) => ({ id, parentId }))).toEqual([
      { id: f.child.id, parentId: f.root.id },
      { id: f.grandchild.id, parentId: f.child.id },
      { id: f.root.id, parentId: null },
      { id: f.target.id, parentId: null },
    ]);
    expect(data.every((entry) => entry.userId === f.owner.id)).toBe(true);
  });

  it("continues to allow duplicate sibling names", async () => {
    const { root, child } = await fixture();
    expect((await create(child.name, root.id)).id).not.toBe(child.id);
    expect((await request("update", { folderId: root.id, name: child.name })).status).toBe(200);
  });

  it("keeps omitted parents on rename/sort and preserves list ordering", async () => {
    const { child } = await fixture();
    const response = await request("update", { folderId: child.id, name: "Renamed", sortOrder: 9 });
    expect(response.status).toBe(200);
    expect(await folder(child.id)).toMatchObject({
      parentId: child.parentId,
      name: "Renamed",
      sortOrder: 9,
    });
    const { data } = (await (await request("list")).json()) as ApiSuccess<Folder[]>;
    expect(data.at(-1)?.id).toBe(child.id);
  });

  it("moves a subtree without changing descendant or member identities", async () => {
    const f = await fixture();
    expect((await request("update", { folderId: f.child.id, parentId: f.target.id })).status).toBe(
      200,
    );
    expect(await folder(f.child.id)).toMatchObject({ parentId: f.target.id });
    expect(await folder(f.grandchild.id)).toEqual(f.grandchild);
    expect(await db.select().from(assets)).toEqual(
      expect.arrayContaining([f.member, f.descendantMember, f.foreignMember]),
    );
  });

  it("moves a folder to root only on explicit null", async () => {
    const { child } = await fixture();
    expect((await request("update", { folderId: child.id, parentId: null })).status).toBe(200);
    expect(await folder(child.id)).toMatchObject({ parentId: null });
  });

  it.each(["create", "update"])(
    "rejects foreign and missing parents on %s without mutations",
    async (action) => {
      const f = await fixture();
      const before = await db.select().from(assetFolders);
      for (const parentId of [f.foreignFolder.id, crypto.randomUUID()]) {
        expect(
          (await request(action, { name: "Must not apply", folderId: f.child.id, parentId }))
            .status,
        ).toBe(404);
      }
      expect(await db.select().from(assetFolders)).toEqual(before);
    },
  );

  it.each(["self", "child", "grandchild"])("rejects moving a folder into its %s", async (kind) => {
    const f = await fixture();
    const parentIds = { self: f.root.id, child: f.child.id, grandchild: f.grandchild.id };
    const response = await request("update", {
      folderId: f.root.id,
      parentId: parentIds[kind as keyof typeof parentIds],
      name: "Must not apply",
    });
    expect(response.status).toBe(400);
    expect(await folder(f.root.id)).toEqual(f.root);
  });

  it("rejects attachment to an existing corrupt cycle without looping", async () => {
    const f = await fixture();
    await db
      .update(assetFolders)
      .set({ parentId: f.grandchild.id })
      .where(eq(assetFolders.id, f.child.id));
    expect((await request("create", { name: "Cycle child", parentId: f.child.id })).status).toBe(
      400,
    );
    expect((await request("update", { folderId: f.target.id, parentId: f.child.id })).status).toBe(
      400,
    );
    expect(await folder(f.target.id)).toEqual(f.target);
  });

  it.each(["foreign", "missing"])("cannot move or rename a %s folder", async (kind) => {
    const f = await fixture();
    const folderId = kind === "foreign" ? f.foreignFolder.id : crypto.randomUUID();
    expect(
      (await request("update", { folderId, parentId: f.root.id, name: "Must not apply" })).status,
    ).toBe(404);
    expect(await folder(f.foreignFolder.id)).toEqual(f.foreignFolder);
  });

  it("deletes only the folder, lifts direct children, and unfiles only its members", async () => {
    const f = await fixture();
    const greatGrandchild = await create("Great grandchild", f.grandchild.id);
    expect((await request("delete", { folderId: f.child.id })).status).toBe(200);
    expect(await folder(f.child.id)).toBeUndefined();
    expect(await folder(f.grandchild.id)).toMatchObject({ parentId: f.root.id });
    expect(await folder(greatGrandchild.id)).toEqual(greatGrandchild);
    const rows = await db.select().from(assets);
    expect(rows).toHaveLength(3);
    expect(rows.find(({ id }) => id === f.member.id)).toMatchObject({
      ...f.member,
      folderId: null,
      updatedAt: expect.any(Date),
    });
    expect(rows).toEqual(expect.arrayContaining([f.descendantMember, f.foreignMember]));
    expect((await request("delete", { folderId: f.child.id })).status).toBe(200);
    expect(await folder(f.grandchild.id)).toMatchObject({ parentId: f.root.id });
  });

  it("lifts children to root when deleting a root folder", async () => {
    const f = await fixture();
    expect((await request("delete", { folderId: f.root.id })).status).toBe(200);
    expect(await folder(f.child.id)).toMatchObject({ parentId: null });
    expect(await folder(f.grandchild.id)).toEqual(f.grandchild);
  });

  it.each(["missing", "foreign", "self", "descendant"])(
    "uses root when a deleted folder has a %s parent chain",
    async (kind) => {
      const f = await fixture();
      const parentIds = {
        missing: crypto.randomUUID(),
        foreign: f.foreignFolder.id,
        self: f.child.id,
        descendant: f.grandchild.id,
      };
      await db
        .update(assetFolders)
        .set({ parentId: parentIds[kind as keyof typeof parentIds] })
        .where(eq(assetFolders.id, f.child.id));
      expect((await request("delete", { folderId: f.child.id })).status).toBe(200);
      expect(await folder(f.grandchild.id)).toMatchObject({ parentId: null });
      expect(await folder(f.foreignFolder.id)).toEqual(f.foreignFolder);
    },
  );

  it.each(["foreign", "missing"])(
    "keeps %s deletion idempotent and leaves other owners untouched",
    async (kind) => {
      const f = await fixture();
      const beforeFolders = await db.select().from(assetFolders);
      const beforeAssets = await db.select().from(assets);
      const folderId = kind === "foreign" ? f.foreignFolder.id : crypto.randomUUID();
      expect((await request("delete", { folderId })).status).toBe(200);
      expect(await db.select().from(assetFolders)).toEqual(beforeFolders);
      expect(await db.select().from(assets)).toEqual(beforeAssets);
    },
  );

  it("serializes concurrent opposite moves so only one can succeed", async () => {
    const f = await fixture();
    const responses = await Promise.all([
      request("update", { folderId: f.root.id, parentId: f.target.id }),
      request("update", { folderId: f.target.id, parentId: f.root.id }),
    ]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 400]);
    const a = await folder(f.root.id);
    const b = await folder(f.target.id);
    expect(a?.parentId === b?.id && b?.parentId === a?.id).toBe(false);
  });

  it.each(["create", "update"])(
    "serializes %s against parent deletion without orphaning a child",
    async (action) => {
      const f = await fixture();
      const [change, deletion] = await Promise.all([
        request(action, { name: "Concurrent child", folderId: f.child.id, parentId: f.target.id }),
        request("delete", { folderId: f.target.id }),
      ]);
      expect([action === "create" ? 201 : 200, 404]).toContain(change.status);
      expect(deletion.status).toBe(200);
      expect(await folder(f.target.id)).toBeUndefined();
      const rows = await db.select().from(assetFolders).where(eq(assetFolders.userId, f.owner.id));
      const ids = new Set(rows.map(({ id }) => id));
      expect(rows.every(({ parentId }) => parentId === null || ids.has(parentId))).toBe(true);
      if (action === "update") {
        expect(await folder(f.child.id)).toMatchObject({
          parentId: change.status === 200 ? null : f.root.id,
        });
      }
    },
  );

  it.each(["list", "create", "update", "delete"])(
    "requires authentication for %s",
    async (action) => {
      expect(
        (await request(action, { name: "Folder", folderId: crypto.randomUUID() })).status,
      ).toBe(401);
    },
  );
});
