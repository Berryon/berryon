import { zValidator } from "@hono/zod-validator";
import { deleteFolderTreeSchema } from "@repo/shared";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import {
  aiImages,
  assetFolderDeleteReceipts,
  assetFolders,
  assets,
  mediaUploads,
} from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { decrementAssetStorageUsage, isMeteredAssetType } from "../../lib/storage-service";
import {
  FOLDER_QUERY_BATCH_SIZE,
  FolderTreeError,
  folderSubtree,
  folderSubtreeAssets,
  lockOwnerFolders,
} from "./folder-tree";
import "../../services/types";

type DeleteReceipt = typeof assetFolderDeleteReceipts.$inferSelect;
type ReadDb = Pick<ReturnType<typeof getDb>, "select">;

async function readReceipt(db: ReadDb, ownerId: string, folderId: string) {
  const [receipt] = await db
    .select()
    .from(assetFolderDeleteReceipts)
    .where(
      and(
        eq(assetFolderDeleteReceipts.folderId, folderId),
        eq(assetFolderDeleteReceipts.userId, ownerId),
      ),
    )
    .limit(1);
  return receipt;
}

export const folderDeleteTreeRoute = new Hono().post(
  "/delete-tree",
  zValidator("json", deleteFolderTreeSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const ownerId = session.user.id;
    const { folderId, teamId } = c.req.valid("json");
    if (teamId) {
      return errors.badRequest(c, "Team folder deletion is not supported yet");
    }
    const db = getDb();
    let receipt: DeleteReceipt | undefined;
    try {
      receipt = await db.transaction(async (tx) => {
        const owned = await lockOwnerFolders(tx, ownerId);
        if (!owned) return undefined;
        const previous = await readReceipt(tx, ownerId, folderId);
        if (previous) return previous;
        const folders = folderSubtree(owned, folderId);
        if (!folders.length) return undefined;
        const members = await folderSubtreeAssets(
          tx,
          { kind: "personal", userId: ownerId },
          folders,
        );
        const objectKeys = [
          ...new Set(
            members.flatMap((asset) =>
              [asset.thumbnailR2Key, asset.r2Key].filter((key): key is string => Boolean(key)),
            ),
          ),
        ];
        const folderIds = folders.map(({ id }) => id);
        let assetCount = 0;
        let folderCount = 0;
        const removedByType = new Map<
          "image" | "video" | "audio" | "prompt",
          { bytes: number; count: number }
        >();
        for (let offset = 0; offset < folderIds.length; offset += FOLDER_QUERY_BATCH_SIZE) {
          const ids = folderIds.slice(offset, offset + FOLDER_QUERY_BATCH_SIZE);
          const removed = await tx
            .delete(assets)
            .where(
              and(eq(assets.userId, ownerId), isNull(assets.teamId), inArray(assets.folderId, ids)),
            )
            .returning();
          for (const asset of removed) {
            if (
              !isMeteredAssetType(asset.type) ||
              !Number.isSafeInteger(asset.fileSize) ||
              asset.fileSize < 0
            )
              throw new Error("Folder asset type or storage size is invalid");
            const acc = removedByType.get(asset.type);
            if (acc) {
              acc.bytes += asset.fileSize;
              acc.count += 1;
            } else {
              removedByType.set(asset.type, { bytes: asset.fileSize, count: 1 });
            }
          }
          assetCount += removed.length;
        }
        for (const [assetType, { bytes, count }] of removedByType) {
          await decrementAssetStorageUsage(ownerId, assetType, bytes, tx, count);
        }
        for (let offset = 0; offset < folderIds.length; offset += FOLDER_QUERY_BATCH_SIZE) {
          const ids = folderIds.slice(offset, offset + FOLDER_QUERY_BATCH_SIZE);
          const removed = await tx
            .delete(assetFolders)
            .where(
              and(
                eq(assetFolders.userId, ownerId),
                isNull(assetFolders.teamId),
                inArray(assetFolders.id, ids),
              ),
            )
            .returning({ id: assetFolders.id });
          folderCount += removed.length;
        }
        const [created] = await tx
          .insert(assetFolderDeleteReceipts)
          .values({
            folderId,
            userId: ownerId,
            objectKeys,
            folderCount,
            assetCount,
          })
          .returning();
        return created;
      });
    } catch (error) {
      try {
        // A lost COMMIT acknowledgement must be reconciled before deleting physical objects.
        receipt = await db.transaction(async (tx) => {
          if (!(await lockOwnerFolders(tx, ownerId))) return undefined;
          return readReceipt(tx, ownerId, folderId);
        });
      } catch (readError) {
        console.error("[Folder Delete] Outcome unknown; retaining physical objects:", readError);
        return errors.internal(c, "Folder deletion outcome is unknown. Retry the same folder.");
      }
      if (!receipt) {
        if (error instanceof FolderTreeError) return errors.badRequest(c, error.message);
        console.error("[Folder Delete] Failed to commit deletion:", error);
        return errors.internal(c, "Folder could not be deleted. Please retry.");
      }
    }
    if (!receipt) return ok(c, { deleted: true, folderCount: 0, assetCount: 0 });
    const result = {
      deleted: true,
      folderCount: receipt.folderCount,
      assetCount: receipt.assetCount,
    };
    if (receipt.cleanedAt) return ok(c, result);
    const r2 = c.var.r2Service;
    if (receipt.objectKeys.length && !r2.isConfigured())
      return errors.serviceUnavailable(
        c,
        "Folder files are pending cleanup. Retry the same folder.",
      );
    try {
      await db.transaction(async (tx) => {
        if (!(await lockOwnerFolders(tx, ownerId))) throw new Error("Folder owner is unavailable");
        const current = await readReceipt(tx, ownerId, folderId);
        if (!current) throw new Error("Folder deletion receipt is unavailable");
        if (current.cleanedAt) return;
        const keys = current.objectKeys;
        for (let offset = 0; offset < keys.length; offset += FOLDER_QUERY_BATCH_SIZE) {
          const batch = keys.slice(offset, offset + FOLDER_QUERY_BATCH_SIZE);
          const [[libraryReference], [canvasReference], [uploadReference]] = await Promise.all([
            tx
              .select({ id: assets.id })
              .from(assets)
              .where(or(inArray(assets.r2Key, batch), inArray(assets.thumbnailR2Key, batch)))
              .limit(1),
            tx
              .select({ id: aiImages.id })
              .from(aiImages)
              .where(inArray(aiImages.r2Key, batch))
              .limit(1),
            tx
              .select({ id: mediaUploads.id })
              .from(mediaUploads)
              .where(inArray(mediaUploads.r2Key, batch))
              .limit(1),
          ]);
          if (libraryReference || canvasReference || uploadReference)
            throw new Error("Folder cleanup keys are still referenced by active media");
        }
        // The committed receipt owns these keys; retain the owner lock against media readmission
        // while batching S3/R2 deletions to minimize lock duration.
        if (keys.length > 0) {
          if (r2.deleteMany) {
            await r2.deleteMany(keys);
          } else {
            await Promise.all(keys.map((key) => r2.delete(key)));
          }
        }
        await tx
          .update(assetFolderDeleteReceipts)
          .set({ cleanedAt: new Date() })
          .where(
            and(
              eq(assetFolderDeleteReceipts.folderId, folderId),
              eq(assetFolderDeleteReceipts.userId, ownerId),
              isNull(assetFolderDeleteReceipts.cleanedAt),
            ),
          );
      });
      return ok(c, result);
    } catch (error) {
      console.error("[Folder Delete] Cleanup pending:", error);
      return errors.internal(c, "Folder files could not be deleted. Retry the same folder.");
    }
  },
);
