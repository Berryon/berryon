import { zValidator } from "@hono/zod-validator";
import { createFolderSchema, deleteFolderSchema, updateFolderSchema } from "@repo/shared";
import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { assetFolders, assets } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";

export const foldersRoute = new Hono()
  .post("/list", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const db = getDb();
    const folders = await db
      .select()
      .from(assetFolders)
      .where(eq(assetFolders.userId, session.user.id))
      .orderBy(asc(assetFolders.sortOrder), asc(assetFolders.name));

    return ok(c, folders);
  })

  .post("/create", zValidator("json", createFolderSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { name } = c.req.valid("json");
    const db = getDb();

    const [folder] = await db
      .insert(assetFolders)
      .values({ userId: session.user.id, name })
      .returning();

    return ok(c, folder, 201);
  })

  .post("/update", zValidator("json", updateFolderSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { folderId, name, sortOrder } = c.req.valid("json");
    const db = getDb();

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (name !== undefined) updates.name = name;
    if (sortOrder !== undefined) updates.sortOrder = sortOrder;

    const [updated] = await db
      .update(assetFolders)
      .set(updates)
      .where(and(eq(assetFolders.id, folderId), eq(assetFolders.userId, session.user.id)))
      .returning();

    if (!updated) return errors.notFound(c, "Folder not found");

    return ok(c, updated);
  })

  .post("/delete", zValidator("json", deleteFolderSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { folderId } = c.req.valid("json");
    const db = getDb();

    await db
      .update(assets)
      .set({ folderId: null, updatedAt: new Date() })
      .where(and(eq(assets.folderId, folderId), eq(assets.userId, session.user.id)));

    await db
      .delete(assetFolders)
      .where(and(eq(assetFolders.id, folderId), eq(assetFolders.userId, session.user.id)));

    return ok(c, { deleted: true });
  });
