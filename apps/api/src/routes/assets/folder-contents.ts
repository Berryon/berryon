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
  lockLibraryFolders,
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
      const contents = await getDb().transaction(async (tx) => {
        const owned = await lockLibraryFolders(tx, scope);
        const folder = owned?.get(folderId);
        if (!owned || !folder) return null;
        const folders = folderSubtree(owned, folderId);
        const assets = await folderSubtreeAssets(tx, scope, folders);
        return { folder, folders, assets };
      });
      if (!contents) return errors.notFound(c, "Folder not found");
      return ok(c, contents);
    } catch (error) {
      if (error instanceof FolderTreeError) return errors.badRequest(c, error.message);
      console.error("[Folder Contents] Failed:", error);
      return errors.internal(c, "Folder contents could not be loaded. Please retry.");
    }
  },
);
