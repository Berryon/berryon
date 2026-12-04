import { zValidator } from "@hono/zod-validator";
import { folderContentsSchema } from "@repo/shared";
import { Hono } from "hono";
import { getDb } from "../../db";
import { resolveLibraryScope } from "../../lib/library-scope";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import {
  FolderTreeError,
  folderSubtree,
  folderSubtreeAssets,
  readLibraryFolders,
} from "./folder-tree";

export const folderContentsRoute = new Hono().post(
  "/contents",
  zValidator("json", folderContentsSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const { folderId, teamId } = c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");
    try {
      const db = getDb();
      const owned = await readLibraryFolders(db, scope);
      const folder = owned.get(folderId);
      if (!folder) return errors.notFound(c, "Folder not found");
      const folders = folderSubtree(owned, folderId);
      const assets = await folderSubtreeAssets(db, scope, folders);
      return ok(c, { folder, folders, assets });
    } catch (error) {
      if (error instanceof FolderTreeError) return errors.badRequest(c, error.message);
      console.error("[Folder Contents] Failed:", error);
      return errors.internal(c, "Folder contents could not be loaded. Please retry.");
    }
  },
);
