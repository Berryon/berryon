import { zValidator } from "@hono/zod-validator";
import {
  createProjectFolderSchema,
  deleteProjectFolderSchema,
  updateProjectFolderSchema,
} from "@repo/shared";
import { and, asc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { projectFolders, projects, user } from "../db/schema";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";

type ProjectFolder = typeof projectFolders.$inferSelect;
type FolderDb = Pick<typeof db, "select" | "update" | "delete">;

const FOLDER_QUERY_BATCH_SIZE = 500;

/**
 * Call inside a transaction so tree validation and mutations see one committed owner tree.
 * Mirrors the library folder lock: every project-folder write takes this owner lock first.
 */
async function lockOwnerFolders(db: FolderDb, ownerId: string) {
  const [owner] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, ownerId))
    .for("update");
  if (!owner) return null;
  const folders = await db
    .select()
    .from(projectFolders)
    .where(eq(projectFolders.userId, ownerId))
    .orderBy(asc(projectFolders.sortOrder), asc(projectFolders.name), asc(projectFolders.id));
  return new Map(folders.map((folder) => [folder.id, folder]));
}

/**
 * Walks the ancestor chain of `parentId` in the owner's tree.
 * "missing" means another owner's folder (or none); "cycle" means the move would close a loop.
 */
function checkParent(
  folders: Map<string, ProjectFolder>,
  parentId: string | null,
  folderId?: string,
) {
  const visited = new Set<string>();
  let ancestorId = parentId;
  while (ancestorId !== null) {
    if (ancestorId === folderId || visited.has(ancestorId)) return "cycle";
    visited.add(ancestorId);
    const ancestor = folders.get(ancestorId);
    if (!ancestor) return "missing";
    ancestorId = ancestor.parentId;
  }
  return null;
}

/** Collects the folder plus every descendant id once, tolerating unexpected cycles in storage. */
function folderSubtreeIds(folders: Map<string, ProjectFolder>, folderId: string) {
  const children = new Map<string, string[]>();
  for (const folder of folders.values()) {
    if (!folder.parentId) continue;
    const siblings = children.get(folder.parentId) ?? [];
    siblings.push(folder.id);
    children.set(folder.parentId, siblings);
  }
  const ids: string[] = [];
  const visited = new Set<string>();
  const pending = [folderId];
  while (pending.length) {
    const id = pending.pop()!;
    if (visited.has(id)) continue;
    visited.add(id);
    ids.push(id);
    for (const childId of children.get(id) ?? []) pending.push(childId);
  }
  return ids;
}

async function updateProjectsToUnfiled(
  tx: FolderDb,
  ownerId: string,
  folderIds: readonly string[],
  updatedAt: Date,
) {
  let movedProjectCount = 0;
  for (let offset = 0; offset < folderIds.length; offset += FOLDER_QUERY_BATCH_SIZE) {
    const batch = folderIds.slice(offset, offset + FOLDER_QUERY_BATCH_SIZE);
    const moved = await tx
      .update(projects)
      .set({ folderId: null, updatedAt })
      .where(and(eq(projects.userId, ownerId), inArray(projects.folderId, batch)))
      .returning({ id: projects.id });
    movedProjectCount += moved.length;
  }
  return movedProjectCount;
}

async function deleteFolders(tx: FolderDb, ownerId: string, folderIds: readonly string[]) {
  let deletedFolderCount = 0;
  for (let offset = 0; offset < folderIds.length; offset += FOLDER_QUERY_BATCH_SIZE) {
    const batch = folderIds.slice(offset, offset + FOLDER_QUERY_BATCH_SIZE);
    const removed = await tx
      .delete(projectFolders)
      .where(and(eq(projectFolders.userId, ownerId), inArray(projectFolders.id, batch)))
      .returning({ id: projectFolders.id });
    deletedFolderCount += removed.length;
  }
  return deletedFolderCount;
}

export const projectFoldersRoute = new Hono()
  /**
   * POST /project-folders/list
   * List the owner's folders in stable tree order.
   */
  .post("/list", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const folders = await db
      .select()
      .from(projectFolders)
      .where(eq(projectFolders.userId, session.user.id))
      .orderBy(asc(projectFolders.sortOrder), asc(projectFolders.name), asc(projectFolders.id));

    return ok(c, folders);
  })

  /**
   * POST /project-folders/create
   * Create a root or nested folder. A parent must belong to the session owner.
   */
  .post("/create", zValidator("json", createProjectFolderSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { name, parentId = null } = c.req.valid("json");

    return db.transaction(async (tx) => {
      const folders = await lockOwnerFolders(tx, session.user.id);
      if (!folders) return errors.notFound(c, "Folder owner not found");
      if (parentId !== null) {
        const invalid = checkParent(folders, parentId);
        if (invalid === "missing") return errors.notFound(c, "Parent folder not found");
        if (invalid === "cycle") {
          return errors.badRequest(c, "Folder parent chain contains a cycle");
        }
      }
      const [folder] = await tx
        .insert(projectFolders)
        .values({ userId: session.user.id, name, parentId })
        .returning();
      return ok(c, folder, 201);
    });
  })

  /**
   * POST /project-folders/update
   * Rename, reorder, or move a folder. Moves cannot target itself or its descendants.
   */
  .post("/update", zValidator("json", updateProjectFolderSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { id, name, parentId, sortOrder } = c.req.valid("json");

    return db.transaction(async (tx) => {
      const folders = await lockOwnerFolders(tx, session.user.id);
      if (!folders?.has(id)) return errors.notFound(c, "Folder not found");
      if (parentId !== undefined) {
        const invalid = checkParent(folders, parentId, id);
        if (invalid === "missing") return errors.notFound(c, "Parent folder not found");
        if (invalid === "cycle") {
          return errors.badRequest(c, "Cannot move a folder into itself or its descendants");
        }
      }

      const updates: {
        name?: string;
        parentId?: string | null;
        sortOrder?: number;
        updatedAt: Date;
      } = { updatedAt: new Date() };
      if (name !== undefined) updates.name = name;
      if (parentId !== undefined) updates.parentId = parentId;
      if (sortOrder !== undefined) updates.sortOrder = sortOrder;

      const [updated] = await tx
        .update(projectFolders)
        .set(updates)
        .where(and(eq(projectFolders.id, id), eq(projectFolders.userId, session.user.id)))
        .returning();
      if (!updated) return errors.notFound(c, "Folder not found");
      return ok(c, updated);
    });
  })

  /**
   * POST /project-folders/delete
   * Delete a folder and all descendants; their projects move to Unfiled instead of being deleted.
   */
  .post("/delete", zValidator("json", deleteProjectFolderSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { id } = c.req.valid("json");
    const ownerId = session.user.id;

    return db.transaction(async (tx) => {
      const folders = await lockOwnerFolders(tx, ownerId);
      if (!folders?.has(id)) return errors.notFound(c, "Folder not found");
      const folderIds = folderSubtreeIds(folders, id);
      // Projects (including soft-deleted rows) must be detached before the folder rows are removed.
      const movedProjectCount = await updateProjectsToUnfiled(tx, ownerId, folderIds, new Date());
      const deletedFolderCount = await deleteFolders(tx, ownerId, folderIds);
      return ok(c, { deletedFolderCount, movedProjectCount });
    });
  });
