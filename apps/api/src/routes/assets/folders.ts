import { zValidator } from "@hono/zod-validator";
import {
  createFolderSchema,
  deleteFolderSchema,
  listFoldersSchema,
  updateFolderSchema,
} from "@repo/shared";
import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { assetFolders, assets } from "../../db/schema";
import {
  assetScopeWhere,
  canWriteLibrary,
  folderOwnerValues,
  folderScopeWhere,
  LIBRARY_FORBIDDEN_MESSAGE,
  resolveLibraryScope,
} from "../../lib/library-scope";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { checkParent, lockLibraryFolders } from "./folder-tree";

export const foldersRoute = new Hono()
  .post("/list", zValidator("json", listFoldersSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { teamId } = c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");

    const db = getDb();
    const folders = await db
      .select()
      .from(assetFolders)
      .where(folderScopeWhere(scope))
      .orderBy(asc(assetFolders.sortOrder), asc(assetFolders.name));

    return ok(c, folders);
  })

  .post("/create", zValidator("json", createFolderSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { name, parentId = null, teamId } = c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");
    if (!canWriteLibrary(scope)) return errors.forbidden(c, LIBRARY_FORBIDDEN_MESSAGE);
    const db = getDb();

    return db.transaction(async (tx) => {
      const folders = await lockLibraryFolders(tx, scope);
      if (!folders) return errors.notFound(c, "Folder owner not found");
      const invalid = checkParent(folders, parentId);
      if (invalid === "missing") return errors.notFound(c, "Parent folder not found");
      if (invalid === "cycle") return errors.badRequest(c, "Folder parent chain contains a cycle");
      const [folder] = await tx
        .insert(assetFolders)
        .values({ ...folderOwnerValues(scope), name, parentId })
        .returning();
      return ok(c, folder, 201);
    });
  })

  .post("/update", zValidator("json", updateFolderSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { folderId, name, sortOrder, parentId, teamId } = c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");
    if (!canWriteLibrary(scope)) return errors.forbidden(c, LIBRARY_FORBIDDEN_MESSAGE);
    const db = getDb();

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (name !== undefined) updates.name = name;
    if (sortOrder !== undefined) updates.sortOrder = sortOrder;
    if (parentId !== undefined) updates.parentId = parentId;

    return db.transaction(async (tx) => {
      const folders = await lockLibraryFolders(tx, scope);
      if (!folders?.has(folderId)) return errors.notFound(c, "Folder not found");
      if (parentId !== undefined) {
        const invalid = checkParent(folders, parentId, folderId);
        if (invalid === "missing") return errors.notFound(c, "Parent folder not found");
        if (invalid === "cycle")
          return errors.badRequest(c, "Cannot move a folder into itself or its descendants");
      }
      const [updated] = await tx
        .update(assetFolders)
        .set(updates)
        .where(and(eq(assetFolders.id, folderId), folderScopeWhere(scope)))
        .returning();
      return ok(c, updated);
    });
  })

  .post("/delete", zValidator("json", deleteFolderSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { folderId, teamId } = c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");
    if (!canWriteLibrary(scope)) return errors.forbidden(c, LIBRARY_FORBIDDEN_MESSAGE);
    const db = getDb();

    return db.transaction(async (tx) => {
      const folders = await lockLibraryFolders(tx, scope);
      const folder = folders?.get(folderId);
      if (!folders || !folder) return ok(c, { deleted: true });
      const parentId = checkParent(folders, folder.parentId, folderId) ? null : folder.parentId;
      const updatedAt = new Date();
      await tx
        .update(assetFolders)
        .set({ parentId, updatedAt })
        .where(and(eq(assetFolders.parentId, folderId), folderScopeWhere(scope)));
      await tx
        .update(assets)
        .set({ folderId: null, updatedAt })
        .where(and(eq(assets.folderId, folderId), assetScopeWhere(scope)));
      await tx
        .delete(assetFolders)
        .where(and(eq(assetFolders.id, folderId), folderScopeWhere(scope)));
      return ok(c, { deleted: true });
    });
  });
